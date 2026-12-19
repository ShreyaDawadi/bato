/**
 * Integration tests: real Express app + real PostgreSQL test database.
 * The AI service is not running during these tests, which lets us verify
 * that Bato degrades gracefully instead of failing.
 */
import { afterAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";

const app = createApp();

afterAll(async () => {
  await pool.end();
});

describe("database migrations", () => {
  it("applies pending migrations and is idempotent on a second run", async () => {
    await runMigrations(() => {});
    const secondRun = await runMigrations(() => {});
    expect(secondRun).toEqual([]);
    const { rows } = await pool.query("SELECT filename FROM schema_migrations ORDER BY filename");
    expect(rows.map((r) => r.filename)).toContain("0001_enable_postgis.sql");
  });

  it("has a working PostGIS geography distance function", async () => {
    // Ratna Park area to Koteshwor area, roughly 4–6 km apart.
    // (Illustrative coordinates for a math check only, not verified stop data.)
    const { rows } = await pool.query<{ meters: number }>(
      `SELECT ST_Distance(
         ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
         ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography
       ) AS meters`,
      [85.3152, 27.7041, 85.3497, 27.6789],
    );
    expect(rows[0]!.meters).toBeGreaterThan(3000);
    expect(rows[0]!.meters).toBeLessThan(7000);
  });
});

describe("GET /api/v1/health", () => {
  it("reports the database and PostGIS as ok", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body.services.database.status).toBe("ok");
    expect(res.body.services.database.postgisVersion).toMatch(/^\d+\.\d+/);
  });

  it("reports 'degraded' (not 'down') when the AI service is unreachable", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.body.services.aiService.status).toBe("unavailable");
    expect(res.body.status).toBe("degraded");
  });

  it("sets security headers via helmet", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});

describe("GET /api/v1/health/live", () => {
  it("answers without asking the database, so that it can sleep", async () => {
    const query = vi.spyOn(pool, "query");
    const connect = vi.spyOn(pool, "connect");
    const res = await request(app).get("/api/v1/health/live");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
    expect(query).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});

describe("error handling", () => {
  it("returns a JSON 404 for unknown endpoints", async () => {
    const res = await request(app).get("/api/v1/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("rejects malformed JSON with a 400", async () => {
    const res = await request(app)
      .post("/api/v1/health")
      .set("Content-Type", "application/json")
      .send("{not json");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("BAD_REQUEST");
  });

  it("rejects bodies over 100kb with a 413", async () => {
    const res = await request(app)
      .post("/api/v1/health")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ text: "x".repeat(150_000) }));
    expect(res.status).toBe(413);
  });
});

describe("CORS", () => {
  it("allows the configured frontend origin", async () => {
    const res = await request(app).get("/api/v1/health").set("Origin", "http://localhost:3000");
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
  });

  it("does not allow an unknown origin", async () => {
    const res = await request(app).get("/api/v1/health").set("Origin", "https://evil.example");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
