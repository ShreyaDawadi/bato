/**
 * Routing tests on the demo network (drawn in database/seeds/development).
 * Everything runs in a transaction that is rolled back.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PoolClient } from "pg";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";
import { runSeeds } from "../../src/db/seed.js";
import { findJourneys, type Journey } from "../../src/services/journeyService.js";

let client: PoolClient;
let ids: Record<string, string>;

beforeAll(async () => {
  await runMigrations(() => {});
});
beforeEach(async () => {
  client = await pool.connect();
  await client.query("BEGIN");
  await runSeeds(client);
  const { rows } = await client.query(
    "SELECT right(name, 1) AS letter, id FROM stops WHERE verification_status = 'demo'",
  );
  ids = Object.fromEntries(rows.map((r) => [r.letter, r.id]));
});
afterEach(async () => {
  await client.query("ROLLBACK");
  client.release();
});
afterAll(async () => {
  await pool.end();
});

const search = (from: string, to: string, limit?: number) =>
  findJourneys(ids[from]!, ids[to]!, { db: client, limit });

/** "DEMO-1:BC + DEMO-2:CG" = ride DEMO-1 from B to C, then DEMO-2 from C to G. */
const describeJourney = (j: Journey) =>
  j.legs.map((l) => `${l.routeCode}:${l.stops.map((s) => s.name.slice(-1)).join("")}`).join(" + ");
const summary = async (from: string, to: string, limit?: number) =>
  (await search(from, to, limit)).map(describeJourney);

async function addRoute(code: string, letters: string, orders?: number[]): Promise<void> {
  const { rows } = await client.query(
    `INSERT INTO routes (route_name, route_code, vehicle_type_id, direction_label, verification_status)
     SELECT 'Demo Extra', $1, id, 'Extra', 'demo' FROM vehicle_types WHERE code = 'bus' RETURNING id`,
    [code],
  );
  for (const [i, letter] of [...letters].entries()) {
    await client.query("INSERT INTO route_stops (route_id, stop_id, stop_order) VALUES ($1, $2, $3)", [
      rows[0].id, ids[letter], orders?.[i] ?? i + 1,
    ]);
  }
}

describe("direct journeys", () => {
  it("rides from the boarding stop to the destination only", async () => {
    expect(await summary("B", "D")).toEqual(["DEMO-1:BCD"]);
  });

  it("uses the return route for the opposite direction", async () => {
    const [journey] = await search("D", "B");
    expect(describeJourney(journey!)).toBe("DEMO-1:DCB");
    expect(journey!.legs[0]!.directionLabel).toBe("E to A");
  });

  it("never rides a one-way route backwards", async () => {
    // DEMO-2 runs F -> C only, so C -> F needs a change.
    expect(await summary("C", "F")).toEqual(["DEMO-1:CBA + DEMO-3:AF"]);
  });

  it("boards a circular route at the right visit", async () => {
    expect((await summary("G", "A"))[0]).toBe("DEMO-3:GA");
    expect((await summary("A", "F"))[0]).toBe("DEMO-3:AF");
  });

  it("takes the shortest ride when a route passes the stop twice", async () => {
    await addRoute("LOOP", "HBDHE");
    expect(await summary("H", "E")).toEqual(["LOOP:HE"]);
  });

  it("counts real stops, not gaps in stop_order", async () => {
    await addRoute("GAPS", "HBE", [1, 5, 40]);
    const [journey] = await search("H", "E");
    expect(journey).toMatchObject({ transfers: 0, stopCount: 2 });
  });
});

describe("one-transfer journeys", () => {
  it("changes at the shared stop", async () => {
    const [journey] = await search("B", "G");
    expect(describeJourney(journey!)).toBe("DEMO-1:BC + DEMO-2:CG");
    expect(journey).toMatchObject({ transfers: 1, stopCount: 2 });
  });

  it("lists alternatives from fewest stops to most", async () => {
    expect(await summary("F", "E")).toEqual(["DEMO-2:FC + DEMO-1:CDE", "DEMO-3:FGA + DEMO-1:ABCDE"]);
  });

  it("puts direct journeys first", async () => {
    expect(await summary("A", "G")).toEqual(["DEMO-3:AFG", "DEMO-1:ABC + DEMO-2:CG"]);
  });

  it("does not suggest a change when either bus does the whole trip", async () => {
    expect(await summary("A", "E")).toEqual(["DEMO-1:ABCDE"]);
  });

  it("picks the best of several shared stops", async () => {
    await addRoute("SHARED", "BCDH");
    // From A, the first bus could be left at B, C or D; all take 4 stops, so change earliest.
    expect((await summary("A", "H"))[0]).toBe("DEMO-1:AB + SHARED:BCDH");
  });
});

describe("journeys with more changes", () => {
  /** Only the routes of the test, so that the demo network does not offer shortcuts. */
  const onlyNewRoutes = () => client.query("UPDATE routes SET is_active = false WHERE route_code LIKE 'DEMO-%'");

  it("changes twice when nothing shorter exists", async () => {
    await addRoute("LAST", "GH");
    const [journey, ...others] = await search("B", "H");
    expect(describeJourney(journey!)).toBe("DEMO-1:BC + DEMO-2:CG + LAST:GH");
    expect(journey).toMatchObject({ transfers: 2, stopCount: 3 });
    // Going back to A for the loop takes more stops with as many changes.
    expect(others).toEqual([]);
  });

  it("up to three changes, never four", async () => {
    await onlyNewRoutes();
    for (const [code, letters] of [["R1", "AB"], ["R2", "BC"], ["R3", "CD"], ["R4", "DE"]]) await addRoute(code, letters);
    expect(await summary("A", "D")).toEqual(["R1:AB + R2:BC + R3:CD"]);
    expect(await summary("A", "E")).toEqual(["R1:AB + R2:BC + R3:CD + R4:DE"]);
    await addRoute("R5", "EF");
    expect(await summary("A", "F")).toEqual([]);
  });

  it("only when they have fewer stops than a journey with fewer changes", async () => {
    await addRoute("LAST", "GH");
    await addRoute("SAME", "BDEH"); // 3 stops, like the journey with two changes
    expect(await summary("B", "H")).toEqual(["SAME:BDEH"]);
    await addRoute("SLOW", "BADEFH"); // 5 stops
    await client.query("DELETE FROM routes WHERE route_code = 'SAME'");
    expect(await summary("B", "H")).toEqual(["SLOW:BADEFH", "DEMO-1:BC + DEMO-2:CG + LAST:GH"]);
  });

  it("with a short walk between two of the buses", async () => {
    await onlyNewRoutes();
    await client.query(
      "UPDATE stops SET location = ST_Project((SELECT location FROM stops WHERE id = $2), 300, radians(90)) WHERE id = $1",
      [ids.H, ids.B],
    );
    await addRoute("W1", "AB");
    await addRoute("W2", "HD");
    await addRoute("W3", "DE");
    const [journey] = await search("A", "E");
    expect(describeJourney(journey!)).toBe("W1:AB + W2:HD + W3:DE");
    expect([...journey!.legs.map((l) => l.walkMeters), journey!.walkToEndMeters]).toEqual([0, 300, 0, 0]);
  });

  it("not through an inactive stop, and not on an inactive route", async () => {
    await addRoute("LAST", "GH");
    await client.query("UPDATE stops SET is_active = false WHERE id = $1", [ids.C]);
    // Without C, the only way to G is back through A and the loop.
    expect(await summary("B", "H")).toEqual(["DEMO-1:BA + DEMO-3:AFG + LAST:GH"]);
    await client.query("UPDATE routes SET is_active = false WHERE route_code = 'DEMO-3'");
    expect(await summary("B", "H")).toEqual([]);
  });

  it("not the same route twice", async () => {
    await onlyNewRoutes();
    await addRoute("ZIG", "ABCD");
    await addRoute("ZAG", "CB");
    await addRoute("END", "BH");
    // ZIG to C, ZAG back to B, ZIG again would be silly; END from B is the answer.
    expect(await summary("A", "H")).toEqual(["ZIG:AB + END:BH"]);
  });
});

describe("what must not be suggested", () => {
  it("inactive routes", async () => {
    const codes = (await search("A", "G")).flatMap((j) => j.legs.map((l) => l.routeCode));
    expect(codes).not.toContain("DEMO-4");
  });

  it("boarding, leaving or changing at an inactive stop", async () => {
    await client.query("UPDATE stops SET is_active = false WHERE id = $1", [ids.C]);
    expect(await summary("C", "E")).toEqual([]);
    expect(await summary("A", "C")).toEqual([]);
    // Without C, B -> G has to go back to A and take the loop.
    expect(await summary("B", "G")).toEqual(["DEMO-1:BA + DEMO-3:AFG"]);
  });

  it("an inactive stop in the list of stops along the way", async () => {
    await client.query("UPDATE stops SET is_active = false WHERE id = $1", [ids.C]);
    const [journey] = await search("B", "D");
    expect(describeJourney(journey!)).toBe("DEMO-1:BD");
    expect(journey!.stopCount).toBe(1);
  });

  it("anything for a stop without routes or an unknown stop", async () => {
    expect(await summary("A", "H")).toEqual([]);
    expect(await findJourneys(ids.A!, "999999999", { db: client })).toEqual([]);
  });

  it("a trip from a stop to itself", async () => {
    await expect(search("A", "A")).rejects.toMatchObject({ status: 400, code: "SAME_STOP" });
  });
});

describe("short walks", () => {
  /** Moves a stop to so many metres east of another one. */
  const place = (letter: string, metersEast: number, of: string) =>
    client.query(
      "UPDATE stops SET location = ST_Project((SELECT location FROM stops WHERE id = $2), $3::float8, radians(90)) WHERE id = $1",
      [ids[letter], ids[of], metersEast],
    );
  const walks = (j: Journey) => [...j.legs.map((l) => l.walkMeters), j.walkToEndMeters];
  const withWalks = async (from: string, to: string) =>
    (await search(from, to)).map((j) => `${describeJourney(j)} ${walks(j).join("-")}`);

  it("to the first bus and from the last one", async () => {
    await place("H", 300, "B"); // no bus stops at H
    expect(await withWalks("H", "D")).toEqual(["DEMO-1:BCD 300-0"]);
    expect(await withWalks("D", "H")).toEqual(["DEMO-1:DCB 0-300"]);
  });

  it("between two buses", async () => {
    await addRoute("NORTH", "HF");
    await client.query("DELETE FROM routes WHERE route_code IN ('DEMO-2', 'DEMO-3')");
    expect(await search("A", "F")).toEqual([]);
    await place("H", 400, "D");
    expect(await withWalks("A", "F")).toEqual(["DEMO-1:ABCD + NORTH:HF 0-400-0"]);
  });

  it("only up to 500 m, and never to a hidden stop", async () => {
    await addRoute("LAST", "FD");
    await client.query("UPDATE stops SET location = NULL WHERE id <> ALL ($1)", [[ids.F, ids.H]]);
    await place("H", 499, "F");
    expect(await withWalks("H", "D")).toContain("LAST:FD 499-0");
    await client.query("UPDATE stops SET is_active = false WHERE id = $1", [ids.F]);
    expect(await search("H", "D")).toEqual([]);
    await client.query("UPDATE stops SET is_active = true WHERE id = $1", [ids.F]);
    await place("H", 502, "F");
    expect(await search("H", "D")).toEqual([]);
  });

  it("only as far as the user chose, also between buses and with more changes", async () => {
    await place("H", 300, "B");
    const shorter = (from: string, to: string, maxWalkMeters: number) =>
      findJourneys(ids[from]!, ids[to]!, { db: client, maxWalkMeters });
    expect((await shorter("H", "D", 310)).map(walks)).toContainEqual([300, 0]);
    expect(await shorter("H", "D", 290)).toEqual([]);
    expect(await shorter("H", "D", 0)).toEqual([]);
    // Without any walking, the buses that stop at both ends still work.
    expect((await shorter("A", "E", 0)).map(walks).flat().every((meters) => meters === 0)).toBe(true);
    expect(await shorter("A", "E", 0)).not.toEqual([]);

    await addRoute("NORTH", "HF");
    await client.query("DELETE FROM routes WHERE route_code IN ('DEMO-2', 'DEMO-3')");
    await place("H", 400, "D");
    expect(await shorter("A", "F", 410)).not.toEqual([]);
    expect(await shorter("A", "F", 390)).toEqual([]);
  });

  it("not when the same bus stops where you are", async () => {
    await place("B", 200, "A");
    expect((await withWalks("A", "E"))[0]).toBe("DEMO-1:ABCDE 0-0");
    expect((await withWalks("E", "A"))[0]).toBe("DEMO-1:EDCBA 0-0");
  });

  it("the whole way when the stops are close, without a longer walk to a bus", async () => {
    await place("H", 300, "B");
    const [first, ...others] = await search("H", "B");
    expect(first).toEqual({ transfers: 0, stopCount: 0, legs: [], walkToEndMeters: 300 });
    for (const journey of others) expect(walks(journey).reduce((a, b) => a + b)).toBeLessThan(300);
  });

  it("do not hide a journey with a change but without walking", async () => {
    // G is now close to B, where DEMO-1 stops, but DEMO-2 goes to G itself.
    await place("G", 450, "B");
    expect(await withWalks("A", "G")).toContain("DEMO-1:ABC + DEMO-2:CG 0-0-0");
  });

  it("come after the same number of stops without walking", async () => {
    await place("H", 300, "B");
    await addRoute("DOOR", "HGE");
    expect(await withWalks("H", "E")).toEqual(["DOOR:HGE 0-0", "DEMO-1:BCDE 300-0"]);
  });

  it("work without a position of the destination", async () => {
    await place("H", 300, "B");
    await client.query("UPDATE stops SET location = NULL WHERE id = $1", [ids.E]);
    expect(await withWalks("H", "E")).toEqual(["DEMO-1:BCDE 300-0"]);
  });
});

describe("result details", () => {
  it("respects the limit", async () => {
    expect(await summary("A", "G", 1)).toEqual(["DEMO-3:AFG"]);
  });

  it("includes names, vehicle and verification status", async () => {
    const [journey] = await search("A", "B");
    expect(journey).toEqual({
      transfers: 0,
      stopCount: 1,
      walkToEndMeters: 0,
      legs: [{
        walkMeters: 0,
        routeId: expect.any(String),
        routeName: "Demo Line 1",
        routeCode: "DEMO-1",
        directionLabel: "A to E",
        verificationStatus: "demo",
        vehicleType: { code: "bus", nameEn: "Bus", nameNe: "बस" },
        stops: [
          { id: ids.A, name: "Demo Stop A", nameNe: "डेमो स्टप A", verificationStatus: "demo", location: { latitude: 27.7, longitude: 85.3 } },
          { id: ids.B, name: "Demo Stop B", nameNe: "डेमो स्टप B", verificationStatus: "demo", location: { latitude: 27.7, longitude: 85.31 } },
        ],
      }],
    });
  });
});
