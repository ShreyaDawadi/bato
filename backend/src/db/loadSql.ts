/** Reads a query from database/queries. Called once, when a service is imported. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export function loadSql(file: string): string {
  return readFileSync(path.resolve(here, "../../../database/queries", file), "utf8");
}
