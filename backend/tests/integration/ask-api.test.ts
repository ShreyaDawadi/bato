/**
 * HTTP tests for "Ask Bato". A small server stands in for the AI service, so these
 * tests check what the API does with its answers; ai-service/tests checks the
 * answers, and e2e/tests/ask.spec.ts both together.
 */
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";
import { runSeeds } from "../../src/db/seed.js";

const app = createApp();
const closedPort = env.AI_SERVICE_URL;
let server: Server;
let ids: Record<string, string>;
/** What the AI service answers next, and what it was asked last. */
let answer: { status: number; body: unknown };
let asked: { key?: unknown; body: { question: string; stops: { id: string; names: string[] }[]; routes: { id: string; name: string; direction: string }[] } };

async function removeDemoData(): Promise<void> {
  await pool.query("DELETE FROM routes WHERE verification_status = 'demo'");
  await pool.query("DELETE FROM stops WHERE verification_status = 'demo'");
}

beforeAll(async () => {
  await runMigrations(() => {});
  await removeDemoData();
  const client = await pool.connect();
  try {
    await runSeeds(client);
  } finally {
    client.release();
  }
  // Positions from Demo Stop A: "Twin" 300 m apart, "Far Twin" about 10 km apart.
  await pool.query(`
    INSERT INTO stops (name, landmark, is_active, verification_status, location)
    SELECT v.name, v.landmark, v.active, 'demo',
           ST_SetSRID(ST_MakePoint(ST_X(a.location::geometry) + v.east, ST_Y(a.location::geometry) + v.north), 4326)
    FROM stops a, (VALUES
      ('Twin Demo', 'one', true, 0.0, 0.0010), ('Twin Demo', 'two', true, 0.0, 0.0037),
      ('Far Twin Demo', 'one', true, 0.0, 0.0010), ('Far Twin Demo', 'two', true, 0.1, 0.0010),
      ('Closed Demo', 'one', false, 0.0, 0.0)
    ) AS v (name, landmark, active, east, north)
    WHERE a.name = 'Demo Stop A'`);
  const { rows } = await pool.query("SELECT id, name, landmark FROM stops WHERE verification_status = 'demo'");
  ids = Object.fromEntries(
    rows.map((r) => [r.name.startsWith("Demo Stop") ? r.name.replace("Demo Stop ", "") : `${r.name} ${r.landmark}`, r.id]),
  );

  server = createServer((req, res) => {
    let text = "";
    req.on("data", (part) => (text += part));
    req.on("end", () => {
      asked = { key: req.headers["x-internal-api-key"], body: JSON.parse(text) };
      res.writeHead(answer.status, { "Content-Type": "application/json" }).end(JSON.stringify(answer.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
});
beforeEach(() => {
  env.AI_SERVICE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  env.AI_SERVICE_URL = closedPort;
  server.close();
  await removeDemoData();
  await pool.end();
});

const ask = (question: unknown = "A to B") => request(app).post("/api/v1/ask").send({ question });
const place = (text: string, ...matches: [id: string, score: number][]) => ({
  text,
  matches: matches.map(([id, score]) => ({ id, score })),
});
const understood = (start: unknown, end: unknown, about: unknown = null, routes: string[] = []) => {
  answer = { status: 200, body: { start, end, about, routes } };
};
const landmarks = (choices: { name: string; landmark: string }[]) => choices.map((c) => `${c.name} ${c.landmark}`);

describe("POST /api/v1/ask", () => {
  it("answers with the two stops when there is no doubt", async () => {
    understood(place("a", [ids.A!, 100], [ids.G!, 85]), place("b", [ids.B!, 92]));
    const res = await ask("  a   to b ");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body.from).toMatchObject({ heard: "a", stop: { id: ids.A, name: "Demo Stop A" }, choices: [] });
    expect(res.body.to).toMatchObject({ heard: "b", stop: { id: ids.B }, choices: [] });
    expect(asked.key).toBe(env.AI_SERVICE_API_KEY);
    expect(asked.body.question).toBe("a to b");
    expect(asked.body.stops.find((s) => s.id === ids.A)!.names).toContain("Demo Stop A");
    expect(asked.body.stops.map((s) => s.id)).not.toContain(ids["Closed Demo one"]);
  });

  it("gives a choice when stops are equally likely, or none is likely enough", async () => {
    understood(place("demo", [ids.A!, 90], [ids.G!, 88], [ids.C!, 82]), place("dmo", [ids.B!, 82]));
    const { body } = await ask();
    expect(body.from.stop).toBeNull();
    expect(body.from.choices.map((c: { id: string }) => c.id)).toEqual([ids.A, ids.G]);
    expect(body.to).toMatchObject({ stop: null, choices: [{ id: ids.B }] });
  });

  it("treats stops with one name as one place only when they are close", async () => {
    understood(
      place("twin", [ids["Twin Demo one"]!, 100], [ids["Twin Demo two"]!, 100]),
      place("far twin", [ids["Far Twin Demo one"]!, 100], [ids["Far Twin Demo two"]!, 100]),
    );
    const { body } = await ask();
    expect(body.from.stop).toMatchObject({ name: "Twin Demo", landmark: "one" });
    // The second one has no bus, so it cannot be what the person needs.
    expect(body.to.stop).toMatchObject({ name: "Far Twin Demo", landmark: "one" });
  });

  it("tells apart distant stops with one name by the stop next to them", async () => {
    const { rows } = await pool.query("SELECT id FROM routes WHERE direction_label = 'A to E'");
    await pool.query(
      `INSERT INTO route_stops (route_id, stop_id, stop_order)
       SELECT $1, $2, max(stop_order) + 1 FROM route_stops WHERE route_id = $1`,
      [rows[0].id, ids["Far Twin Demo two"]],
    );
    understood(null, place("far twin", [ids["Far Twin Demo one"]!, 100], [ids["Far Twin Demo two"]!, 100]));
    const { body } = await ask();
    expect(body.from).toBeNull();
    expect(body.to.stop).toBeNull();
    expect(landmarks(body.to.choices)).toEqual(["Far Twin Demo one", "Far Twin Demo two"]);
    expect(body.to.choices[0].near.name).not.toBe("Far Twin Demo");
  });

  it("repeats a place it does not know, and leaves out stops that were closed meanwhile", async () => {
    understood(place("Pokhara"), place("closed", [ids["Closed Demo one"]!, 100]));
    const { body } = await ask();
    expect(body).toEqual({
      from: { heard: "Pokhara", stop: null, choices: [] },
      to: { heard: "closed", stop: null, choices: [] },
      about: null,
      routes: [],
    });
  });

  it("answers a question about a route with the routes, best first, without hidden ones", async () => {
    const { rows } = await pool.query("SELECT id, route_name || ': ' || direction_label AS name FROM routes WHERE verification_status = 'demo'");
    const route = Object.fromEntries(rows.map((r) => [r.name, r.id]));
    const [one, two, circular] = [route["Demo Line 1: E to A"], route["Demo Line 2: F to G"], route["Demo Circular: Loop from A"]];
    understood(null, null, null, [two, circular, one]);
    await pool.query("UPDATE routes SET is_active = false WHERE id = $1", [circular]);
    try {
      const { body } = await ask("where does the demo line go?");
      expect(body).toMatchObject({ from: null, to: null, about: null });
      expect(body.routes.map((r: { id: string }) => r.id)).toEqual([two, one]);
      expect(body.routes[1]).toMatchObject({ routeName: "Demo Line 1", directionLabel: "E to A", firstStop: "Demo Stop E", lastStop: "Demo Stop A" });
      expect(asked.body.routes).toContainEqual({ id: one, name: "Demo Line 1", code: "DEMO-1", direction: "E to A", vehicle: "bus" });
      expect(asked.body.routes.map((r) => r.id)).not.toContain(circular);
    } finally {
      await pool.query("UPDATE routes SET is_active = true WHERE id = $1", [circular]);
    }
  });

  it("answers a question about the buses at one stop with that stop", async () => {
    understood(null, null, place("a", [ids.A!, 100]));
    const { body } = await ask("which buses stop at a?");
    expect(body).toMatchObject({ from: null, to: null, about: { heard: "a", stop: { id: ids.A }, choices: [] } });
  });

  it("says so when the AI service is broken or not running", async () => {
    answer = { status: 500, body: {} };
    expect((await ask()).body.error.code).toBe("ASK_UNAVAILABLE");
    env.AI_SERVICE_URL = closedPort;
    const res = await ask();
    expect([res.status, res.body.error.code]).toEqual([503, "ASK_UNAVAILABLE"]);
  });

  it("refuses empty and very long questions", async () => {
    for (const question of [null, "", "   ", "a".repeat(201), 5, "a\0b"]) {
      expect((await ask(question)).status, String(question)).toBe(400);
    }
  });
});
