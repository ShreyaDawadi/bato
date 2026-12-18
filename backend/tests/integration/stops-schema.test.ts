/**
 * Database rule tests for vehicle_types and stops (migration 0002).
 *
 * Each test runs inside a transaction that is rolled back at the end, so
 * nothing it inserts is left in the test database.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PoolClient } from "pg";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";

let client: PoolClient;

beforeAll(async () => {
  await runMigrations(() => {});
});
beforeEach(async () => {
  client = await pool.connect();
  await client.query("BEGIN");
});
afterEach(async () => {
  await client.query("ROLLBACK");
  client.release();
});
afterAll(async () => {
  await pool.end();
});

/** Runs a statement inside a savepoint and returns the error message, if any. */
async function expectFailure(sql: string, params: unknown[] = []): Promise<string> {
  await client.query("SAVEPOINT attempt");
  try {
    await client.query(sql, params);
  } catch (error) {
    await client.query("ROLLBACK TO SAVEPOINT attempt");
    return (error as Error).message;
  }
  throw new Error("Expected the statement to fail, but it succeeded");
}

const insertStop = `
  INSERT INTO stops (name, name_ne, area, location, verification_status, last_verified_at)
  VALUES ($1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, $6, $7)
  RETURNING id, created_at, updated_at`;

describe("vehicle_types", () => {
  it("contains the four general vehicle categories", async () => {
    const { rows } = await client.query("SELECT code FROM vehicle_types ORDER BY id");
    expect(rows.map((r) => r.code)).toEqual(["bus", "minibus", "microbus", "tempo"]);
  });

  it("rejects a duplicate code", async () => {
    const message = await expectFailure(
      "INSERT INTO vehicle_types (code, name_en, name_ne) VALUES ('bus', 'Bus', 'बस')",
    );
    expect(message).toMatch(/duplicate key/);
  });
});

describe("stops", () => {
  it("stores a demo stop with a location and a Nepali name", async () => {
    const { rows } = await client.query(insertStop, [
      "Demo Stop A", "डेमो स्टप", "Demo Area", 85.3, 27.7, "demo", null,
    ]);
    expect(rows[0].id).toBeDefined();
    const check = await client.query("SELECT name_ne FROM stops WHERE id = $1", [rows[0].id]);
    expect(check.rows[0].name_ne).toBe("डेमो स्टप");
  });

  it("allows two different stops with the same name", async () => {
    await client.query(insertStop, ["Same Name", null, "North side", 85.3, 27.7, "demo", null]);
    await client.query(insertStop, ["Same Name", null, "South side", 85.3001, 27.6999, "demo", null]);
    const { rows } = await client.query("SELECT count(*)::int AS n FROM stops WHERE name = 'Same Name'");
    expect(rows[0].n).toBe(2);
  });

  it("rejects an unknown verification status", async () => {
    const message = await expectFailure(insertStop, ["X Stop", null, null, 85.3, 27.7, "official", null]);
    expect(message).toMatch(/check constraint/);
  });

  it("rejects a 'verified' stop without a verification date", async () => {
    const message = await expectFailure(insertStop, ["X Stop", null, null, 85.3, 27.7, "verified", null]);
    expect(message).toMatch(/stops_verified_has_date/);
  });

  it("rejects coordinates with latitude and longitude swapped", async () => {
    const message = await expectFailure(insertStop, ["X Stop", null, null, 27.7, 85.3, "demo", null]);
    expect(message).toMatch(/stops_location_in_valley|latitude/i);
  });

  it("rejects a one-letter name", async () => {
    const message = await expectFailure(insertStop, ["X", null, null, 85.3, 27.7, "demo", null]);
    expect(message).toMatch(/check constraint/);
  });

  it("updates updated_at automatically when a stop changes", async () => {
    const { rows } = await client.query(insertStop, ["Demo Stop B", null, null, 85.3, 27.7, "demo", null]);
    // now() is fixed for a whole transaction, so compare with clock_timestamp() instead.
    await client.query("SELECT pg_sleep(0.01)");
    await client.query(
      "UPDATE stops SET area = 'Changed', updated_at = clock_timestamp() - interval '1 day' WHERE id = $1",
      [rows[0].id],
    );
    const after = await client.query("SELECT updated_at, created_at FROM stops WHERE id = $1", [rows[0].id]);
    // The trigger overwrote our fake "1 day ago" value with now().
    expect(after.rows[0].updated_at.getTime()).toBe(after.rows[0].created_at.getTime());
  });

  it("finds stops by partial name using the trigram index", async () => {
    await client.query(insertStop, ["Demo Koteshwor", null, null, 85.3, 27.7, "demo", null]);
    const { rows } = await client.query(
      "SELECT name FROM stops WHERE lower(name) LIKE '%' || $1 || '%'",
      ["kotesh"],
    );
    expect(rows.map((r) => r.name)).toContain("Demo Koteshwor");
  });
});
