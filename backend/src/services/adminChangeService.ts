/** A record of who changed which stop, route, suggestion or role. Rows are only ever added. */
import type { PoolClient } from "pg";
import { pool } from "../config/database.js";
import type { AdminRoute } from "./adminRouteService.js";
import type { AdminStop } from "./adminStopService.js";
import type { AdminSuggestion } from "./suggestionService.js";

export type Subject = "stop" | "route" | "suggestion" | "user";
export type Action = "created" | "changed" | "approved" | "rejected" | "made_admin" | "removed_admin";
type Snapshot = Record<string, unknown>;

/** Who made a change. id is null for the command line. */
export type Changer = { id: string | null; name: string };
export const COMMAND_LINE: Changer = { id: null, name: "Command line" };

export type AdminChange = {
  id: string;
  subject: Subject;
  subjectId: string;
  action: Action;
  /** The item's name, as it was after the change. */
  name: string;
  admin: { id: string | null; name: string };
  /** The fields that differ between before and after, in the order of "after". */
  fields: string[];
  before: Snapshot | null;
  after: Snapshot | null;
  createdAt: Date;
};

/**
 * What a stop looks like in the record. Values the database works out by
 * itself, such as the time of the change, are left out.
 */
export const stopSnapshot = (stop: AdminStop): Snapshot => ({
  name: stop.name,
  nameNe: stop.nameNe,
  area: stop.area,
  municipality: stop.municipality,
  landmark: stop.landmark,
  location: stop.location,
  aliases: stop.aliases,
  isActive: stop.isActive,
  verificationStatus: stop.verificationStatus,
});

export const routeSnapshot = (route: AdminRoute): Snapshot => ({
  routeName: route.routeName,
  routeCode: route.routeCode,
  directionLabel: route.directionLabel,
  vehicleType: route.vehicleType.code,
  reverseRoute: route.reverseRoute,
  stops: route.stops.map(({ id, name }) => ({ id, name })),
  isActive: route.isActive,
  verificationStatus: route.verificationStatus,
});

export const suggestionSnapshot = (suggestion: Pick<AdminSuggestion, "status" | "reviewerNote" | "message">) => ({
  message: suggestion.message,
  status: suggestion.status,
  reviewerNote: suggestion.reviewerNote,
});

/** Keys whose values differ. JSONB keeps no key order, so objects are compared key by key. */
export function changedFields(before: Snapshot | null, after: Snapshot | null): string[] {
  const keys = [...new Set([...Object.keys(after ?? {}), ...Object.keys(before ?? {})])];
  return keys.filter((key) => !same(before?.[key], after?.[key]));
}

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  return (
    aKeys.length === bKeys.length &&
    aKeys.every((key) => same((a as Snapshot)[key], (b as Snapshot)[key]))
  );
}

/**
 * Adds a row in the same transaction as the change itself, so there is never
 * a change without a record or a record without a change. A save that
 * changes nothing is not recorded.
 */
export async function recordChange(
  client: Pick<PoolClient, "query">,
  change: { by: Changer; subject: Subject; subjectId: string; action: Action; before: Snapshot | null; after: Snapshot },
): Promise<void> {
  if (change.before && changedFields(change.before, change.after).length === 0) return;
  await client.query(
    `INSERT INTO admin_changes (admin_id, admin_name, subject, subject_id, action, before, after)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [change.by.id, change.by.name, change.subject, change.subjectId, change.action,
      change.before && JSON.stringify(change.before), JSON.stringify(change.after)],
  );
}

type Row = Omit<AdminChange, "name" | "fields" | "admin"> & { adminId: string | null; adminName: string };

function nameOf(subject: Subject, item: Snapshot): string {
  const text = (key: string) => (typeof item[key] === "string" ? (item[key] as string) : "");
  if (subject === "route") return `${text("routeName")} (${text("directionLabel")})`;
  if (subject === "user") return text("email");
  if (subject === "suggestion") {
    const message = text("message");
    return message.length > 60 ? `${message.slice(0, 59)}…` : message;
  }
  return text("name");
}

/** Latest first. Without a subject, the changes of everything. */
export async function listChanges(
  filter: { subject?: Subject; subjectId?: string },
  limit: number,
  offset: number,
): Promise<{ total: number; changes: AdminChange[] }> {
  // A filter that is NULL matches everything.
  const where = `WHERE ($1::text IS NULL OR subject = $1) AND ($2::bigint IS NULL OR subject_id = $2)`;
  const values = [filter.subject ?? null, filter.subjectId ?? null];
  const count = await pool.query<{ total: number }>(
    `SELECT count(*)::int AS total FROM admin_changes ${where}`,
    values,
  );
  const { rows } = await pool.query<Row>(
    `SELECT id::text, subject, subject_id::text AS "subjectId", action, before, after,
            admin_id::text AS "adminId", admin_name AS "adminName", created_at AS "createdAt"
     FROM admin_changes ${where}
     ORDER BY created_at DESC, id DESC
     LIMIT $3 OFFSET $4`,
    [...values, limit, offset],
  );
  const changes = rows.map(({ adminId, adminName, ...row }) => ({
    ...row,
    name: nameOf(row.subject, row.after ?? row.before ?? {}),
    admin: { id: adminId, name: adminName },
    fields: changedFields(row.before, row.after),
  }));
  return { total: count.rows[0]!.total, changes };
}
