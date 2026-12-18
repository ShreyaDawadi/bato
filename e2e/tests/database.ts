/** Direct access to the throwaway test database, to prepare data and check results. */
import pg from "pg";

// Port 5434 is the database of the test stack, never the development one (5433).
export const pool = new pg.Pool({
  connectionString: "postgresql://bato:bato_dev_password@localhost:5434/bato_dev",
  max: 2,
});

export async function query<Row extends pg.QueryResultRow>(sql: string, values?: unknown[]): Promise<Row[]> {
  return (await pool.query<Row>(sql, values)).rows;
}

/** The first column of the first row, as text. Null when there is no row. */
export async function value(sql: string, values?: unknown[]): Promise<string | null> {
  const [row] = await query<Record<string, unknown>>(sql, values);
  const found = row && Object.values(row)[0];
  return found === null || found === undefined ? null : String(found);
}

export async function stopId(name: string): Promise<string> {
  const id = await value("SELECT id FROM stops WHERE name = $1 ORDER BY id", [name]);
  if (!id) throw new Error(`No stop called ${name}`);
  return id;
}
