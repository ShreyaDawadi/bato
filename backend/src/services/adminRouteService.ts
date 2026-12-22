/** Adding and changing routes with their stop lists. Routes are hidden, never deleted. */
import type { PoolClient } from "pg";
import { pool } from "../config/database.js";
import { inTransaction } from "../db/transaction.js";
import { recordChange, routeSnapshot, type Changer } from "./adminChangeService.js";
import { HttpError } from "../utils/httpError.js";
import { escapeLike, normalizeSearchText } from "../utils/searchText.js";
import type { RouteBase } from "./routeService.js";
import type { Stop, VerificationStatus } from "./stopService.js";

type RouteInput = Pick<RouteBase, "routeName" | "routeCode" | "directionLabel"> & {
  /** The code of the vehicle type, e.g. "bus". */
  vehicleType: string;
  reverseRouteId: string | null;
  /** In travel order. */
  stopIds: string[];
  isActive: boolean;
  verificationStatus: Exclude<VerificationStatus, "demo">;
};

export type AdminRoute = RouteBase & {
  isActive: boolean;
  lastVerifiedAt: Date | null;
  updatedAt: Date;
  reverseRoute: { id: string; routeName: string; directionLabel: string } | null;
  stops: (Stop & { isActive: boolean })[];
};

const SELECT_ROUTE = `
  SELECT r.id, r.route_name AS "routeName", r.route_code AS "routeCode", r.direction_label AS "directionLabel",
         r.verification_status AS "verificationStatus", r.is_active AS "isActive",
         r.last_verified_at AS "lastVerifiedAt", r.updated_at AS "updatedAt",
         json_build_object('code', v.code, 'nameEn', v.name_en, 'nameNe', v.name_ne) AS "vehicleType",
         CASE WHEN back.id IS NOT NULL THEN json_build_object(
           'id', back.id::text, 'routeName', back.route_name, 'directionLabel', back.direction_label
         ) END AS "reverseRoute",
         COALESCE((
           SELECT json_agg(json_build_object(
                    'id', s.id::text, 'name', s.name, 'nameNe', s.name_ne,
                    'area', s.area, 'municipality', s.municipality, 'landmark', s.landmark,
                    'verificationStatus', s.verification_status, 'isActive', s.is_active
                  ) ORDER BY rs.stop_order)
           FROM route_stops rs JOIN stops s ON s.id = rs.stop_id
           WHERE rs.route_id = r.id
         ), '[]'::json) AS stops
  FROM routes r
  JOIN vehicle_types v ON v.id = r.vehicle_type_id
  LEFT JOIN routes back ON back.id = r.reverse_route_id`;

export async function findRouteForAdmin(id: string, db: Pick<PoolClient, "query"> = pool): Promise<AdminRoute | null> {
  const { rows } = await db.query<AdminRoute>(`${SELECT_ROUTE} WHERE r.id = $1`, [id]);
  return rows[0] ?? null;
}

export async function listRoutesForAdmin(
  filter: { q?: string; status?: VerificationStatus; active?: boolean },
  limit: number,
  offset: number,
): Promise<{ total: number; routes: AdminRoute[] }> {
  const pattern = filter.q === undefined ? null : `%${escapeLike(normalizeSearchText(filter.q))}%`;
  // A filter that is NULL matches everything.
  const where = `
    WHERE ($1::text IS NULL OR lower(r.route_name) LIKE $1 OR lower(r.route_code) LIKE $1)
      AND ($2::text IS NULL OR r.verification_status = $2)
      AND ($3::boolean IS NULL OR r.is_active = $3)`;
  const values = [pattern, filter.status ?? null, filter.active ?? null];
  const count = await pool.query<{ total: number }>(`SELECT count(*)::int AS total FROM routes r ${where}`, values);
  const { rows } = await pool.query<AdminRoute>(
    `${SELECT_ROUTE} ${where} ORDER BY lower(r.route_name), r.direction_label, r.id LIMIT $4 OFFSET $5`,
    [...values, limit, offset],
  );
  return { total: count.rows[0]!.total, routes: rows };
}

type LockedRoute = { id: string; status: VerificationStatus; updatedAt: Date };

/**
 * Locks the route being changed, its present return route and its new one.
 * Always in the order of their ids: two admins who link the same two routes
 * from opposite sides then wait for each other instead of getting stuck.
 */
async function lockRoutes(client: PoolClient, id: string | null, reverseId: string | null) {
  const { rows } = await client.query<LockedRoute>(
    `SELECT id, verification_status AS status, updated_at AS "updatedAt"
     FROM routes
     WHERE id IN ($1::bigint, $2::bigint)
        OR reverse_route_id = $1::bigint
        OR id = (SELECT reverse_route_id FROM routes WHERE id = $1::bigint)
     ORDER BY id
     FOR UPDATE`,
    [id, reverseId],
  );
  return new Map(rows.map((row) => [row.id, row]));
}

/** Checks everything that depends on other rows, and returns the vehicle type's id. */
async function checkInput(
  client: PoolClient,
  input: RouteInput,
  ownId: string | null,
  locked: Map<string, LockedRoute>,
  allowDuplicate: boolean,
): Promise<number> {
  const vehicle = await client.query<{ id: number }>("SELECT id FROM vehicle_types WHERE code = $1", [
    input.vehicleType,
  ]);
  if (!vehicle.rows[0]) {
    throw new HttpError(400, "VALIDATION_ERROR", "Unknown vehicle type", [{ path: ["vehicleType"] }]);
  }

  const { rows: stops } = await client.query<{ status: VerificationStatus }>(
    "SELECT verification_status AS status FROM stops WHERE id = ANY ($1::bigint[])",
    [input.stopIds],
  );
  if (stops.length < new Set(input.stopIds).size) throw new HttpError(404, "STOP_NOT_FOUND", "Stop not found");
  // The seed deletes and recreates demo stops, which a real route would block.
  if (stops.some(({ status }) => status === "demo")) {
    throw new HttpError(409, "DEMO_STOP", "Demonstration stops cannot be part of a real route");
  }

  if (input.reverseRouteId) {
    if (input.reverseRouteId === ownId) {
      throw new HttpError(400, "VALIDATION_ERROR", "A route cannot be its own return route", [
        { path: ["reverseRouteId"] },
      ]);
    }
    const reverse = locked.get(input.reverseRouteId);
    if (!reverse) throw new HttpError(404, "REVERSE_NOT_FOUND", "Return route not found");
    if (reverse.status === "demo") throw new HttpError(409, "DEMO_ROUTE", "Demonstration routes cannot be linked");
    const { rowCount } = await client.query(
      `SELECT 1 FROM routes
       WHERE (id = $1 AND reverse_route_id IS DISTINCT FROM $2::bigint AND reverse_route_id IS NOT NULL)
          OR (reverse_route_id = $1 AND id IS DISTINCT FROM $2::bigint)`,
      [input.reverseRouteId, ownId],
    );
    if (rowCount) throw new HttpError(409, "REVERSE_TAKEN", "That route is the return of another route");
  }

  if (!allowDuplicate) {
    // Like stop names: a question to the admin, not a rule.
    const { rowCount } = await client.query(
      `SELECT 1 FROM routes
       WHERE lower(route_name) = lower($1) AND lower(direction_label) = lower($2) AND vehicle_type_id = $3
         AND id IS DISTINCT FROM $4::bigint
         -- Only ask when something changed, not at every later edit.
         AND NOT EXISTS (
           SELECT 1 FROM routes own
           WHERE own.id = $4::bigint AND lower(own.route_name) = lower($1)
             AND lower(own.direction_label) = lower($2) AND own.vehicle_type_id = $3)
       LIMIT 1`,
      [input.routeName, input.directionLabel, vehicle.rows[0].id, ownId],
    );
    if (rowCount) throw new HttpError(409, "ROUTE_EXISTS", "Another route has this name, direction and vehicle");
  }
  return vehicle.rows[0].id;
}

/** Saves the stop list and both sides of the return link. */
async function saveStopsAndReverse(client: PoolClient, id: string, input: RouteInput): Promise<void> {
  await client.query("DELETE FROM route_stops WHERE route_id = $1", [id]);
  await client.query(
    `INSERT INTO route_stops (route_id, stop_id, stop_order)
     SELECT $1, stop_id, position
     FROM unnest($2::bigint[]) WITH ORDINALITY AS given (stop_id, position)`,
    [id, input.stopIds],
  );
  // A former return route must not keep pointing here.
  await client.query(
    "UPDATE routes SET reverse_route_id = NULL WHERE reverse_route_id = $1 AND id IS DISTINCT FROM $2::bigint",
    [id, input.reverseRouteId],
  );
  await client.query(
    "UPDATE routes SET reverse_route_id = $2 WHERE id = $1 AND reverse_route_id IS DISTINCT FROM $2::bigint",
    [id, input.reverseRouteId],
  );
  await client.query(
    "UPDATE routes SET reverse_route_id = $2 WHERE id = $1 AND reverse_route_id IS DISTINCT FROM $2::bigint",
    [input.reverseRouteId, id],
  );
}

/** The other routes whose return link this save can change, as they are now. */
async function linkedSnapshots(client: PoolClient, ownId: string | null, locked: Map<string, LockedRoute>) {
  const snapshots = new Map<string, ReturnType<typeof routeSnapshot>>();
  for (const otherId of locked.keys()) {
    if (otherId === ownId) continue;
    const route = await findRouteForAdmin(otherId, client);
    if (route) snapshots.set(otherId, routeSnapshot(route));
  }
  return snapshots;
}

/** Records the other routes whose return link changed with this save. */
async function recordLinked(client: PoolClient, before: Map<string, ReturnType<typeof routeSnapshot>>, by: Changer) {
  for (const [otherId, snapshot] of before) {
    const after = routeSnapshot((await findRouteForAdmin(otherId, client))!);
    await recordChange(client, { by, subject: "route", subjectId: otherId, action: "changed", before: snapshot, after });
  }
}

export function createRoute(input: RouteInput, allowDuplicate: boolean, by: Changer): Promise<AdminRoute> {
  return inTransaction(async (client) => {
    const locked = await lockRoutes(client, null, input.reverseRouteId);
    const vehicleTypeId = await checkInput(client, input, null, locked, allowDuplicate);
    const linked = await linkedSnapshots(client, null, locked);
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO routes (route_name, route_code, vehicle_type_id, direction_label, is_active,
                           verification_status, last_verified_at)
       VALUES ($1, $2, $3, $4, $5, $6::text, CASE WHEN $6::text = 'verified' THEN now() END)
       RETURNING id`,
      [input.routeName, input.routeCode, vehicleTypeId, input.directionLabel, input.isActive, input.verificationStatus],
    );
    const { id } = rows[0]!;
    await saveStopsAndReverse(client, id, input);
    const route = (await findRouteForAdmin(id, client))!;
    await recordChange(client, { by, subject: "route", subjectId: id, action: "created", before: null, after: routeSnapshot(route) });
    await recordLinked(client, linked, by);
    return route;
  });
}

/** `loadedVersion` is the updatedAt the admin saw when they started editing. */
export function updateRoute(
  id: string,
  input: RouteInput,
  loadedVersion: Date,
  allowDuplicate: boolean,
  by: Changer,
): Promise<AdminRoute> {
  return inTransaction(async (client) => {
    const locked = await lockRoutes(client, id, input.reverseRouteId);
    const current = locked.get(id);
    if (!current) throw new HttpError(404, "ROUTE_NOT_FOUND", "Route not found");
    if (current.status === "demo") throw new HttpError(409, "DEMO_ROUTE", "Demonstration routes cannot be edited");
    if (current.updatedAt.getTime() !== loadedVersion.getTime()) {
      throw new HttpError(409, "ROUTE_CHANGED", "This route was changed after you loaded it");
    }
    const vehicleTypeId = await checkInput(client, input, id, locked, allowDuplicate);
    const before = routeSnapshot((await findRouteForAdmin(id, client))!);
    const linked = await linkedSnapshots(client, id, locked);
    // This always runs, so a change of only the stops also gives a new updated_at.
    await client.query(
      `UPDATE routes
       SET route_name = $1, route_code = $2, vehicle_type_id = $3, direction_label = $4, is_active = $5,
           verification_status = $6::text,
           -- An edit does not count as a new check, so a verified route keeps its date.
           last_verified_at = CASE
             WHEN $6::text <> 'verified' THEN NULL
             WHEN verification_status = 'verified' THEN last_verified_at
             ELSE now()
           END
       WHERE id = $7`,
      [input.routeName, input.routeCode, vehicleTypeId, input.directionLabel, input.isActive,
        input.verificationStatus, id],
    );
    await saveStopsAndReverse(client, id, input);
    const route = (await findRouteForAdmin(id, client))!;
    await recordChange(client, { by, subject: "route", subjectId: id, action: "changed", before, after: routeSnapshot(route) });
    await recordLinked(client, linked, by);
    return route;
  });
}
