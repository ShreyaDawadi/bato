/**
 * Measures the journey queries on a large generated network.
 *
 * Creates 2,000 stops and 400 routes of 30 stops, prints EXPLAIN ANALYZE for
 * both searches and times the graph search for more changes, then rolls
 * everything back, so nothing is kept.
 *
 * Usage (from backend/):  npm run db:explain
 */
import { pool } from "../src/config/database.js";
import { DIRECT_SQL, MAX_WALK_METERS, ONE_TRANSFER_SQL, searchParams, WALKING_SQL } from "../src/services/journeyService.js";
import { findMoreChanges } from "../src/services/routingGraph.js";

const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT setseed(0.42)"); // same "random" network every time
  await client.query(`
    INSERT INTO stops (name, location, verification_status)
    SELECT 'Bench Stop ' || n,
           ST_SetSRID(ST_MakePoint(85.22 + random() * 0.2, 27.62 + random() * 0.17), 4326)::geography, 'demo'
    FROM generate_series(1, 2000) n`);
  await client.query(`
    INSERT INTO routes (route_name, route_code, vehicle_type_id, direction_label, verification_status)
    SELECT 'Bench Route ' || n, 'BENCH', (SELECT min(id) FROM vehicle_types), 'Bench', 'demo'
    FROM generate_series(1, 400) n`);
  await client.query(`
    INSERT INTO route_stops (route_id, stop_id, stop_order)
    SELECT r.id, picked.id, picked.position
    FROM routes r
    CROSS JOIN LATERAL (
      SELECT s.id, row_number() OVER () AS position
      FROM (SELECT id FROM stops WHERE name LIKE 'Bench Stop %' AND r.id > 0
            ORDER BY random() LIMIT 30) s
    ) picked
    WHERE r.route_code = 'BENCH'`);
  await client.query("ANALYZE stops");
  await client.query("ANALYZE routes");
  await client.query("ANALYZE route_stops");

  // First and last stop of one route, so a direct journey is guaranteed.
  const { rows } = await client.query(`
    SELECT (array_agg(stop_id ORDER BY stop_order))[1] AS a,
           (array_agg(stop_id ORDER BY stop_order DESC))[1] AS b
    FROM route_stops
    WHERE route_id = (SELECT min(id) FROM routes WHERE route_code = 'BENCH')`);
  const ends = [rows[0].a, rows[0].b, MAX_WALK_METERS];
  const reachable = await client.query(WALKING_SQL, ends);
  const { params, start, end, walkLimit } = searchParams(reachable.rows, rows[0].b, 5);
  console.log(`${reachable.rowCount} stops within a walk of the start or the destination`);

  for (const [title, sql, values] of [
    ["Walking", WALKING_SQL, ends],
    ["Direct", DIRECT_SQL, params],
    ["One transfer", ONE_TRANSFER_SQL, [...params, MAX_WALK_METERS]],
  ] as const) {
    const found = await client.query(sql, [...values]); // also warms the cache
    const plan = await client.query(`EXPLAIN (ANALYZE, BUFFERS) ${sql}`, [...values]);
    console.log(`\n=== ${title} (${found.rowCount} results) ===`);
    for (const row of plan.rows) console.log(row["QUERY PLAN"]);
  }

  // The worst case: nothing to beat, so every round runs. Includes loading the network.
  const times: number[] = [];
  let found = 0;
  for (let run = 0; run < 6; run++) {
    const began = performance.now();
    found = (await findMoreChanges(client, { start, end, maxWalkMeters: MAX_WALK_METERS, walkLimit, beat: Infinity })).length;
    if (run > 0) times.push(performance.now() - began); // the first run warms the cache
  }
  times.sort((a, b) => a - b);
  console.log(`\n=== More changes, graph search (${found} results) ===`);
  console.log(`median of 5 runs: ${times[2]!.toFixed(1)} ms (fastest ${times[0]!.toFixed(1)}, slowest ${times[4]!.toFixed(1)})`);
} finally {
  await client.query("ROLLBACK");
  client.release();
  await pool.end();
}
