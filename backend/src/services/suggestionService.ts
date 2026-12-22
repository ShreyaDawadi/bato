/** Suggestions from users. They wait for review and never change transport data. */
import { pool } from "../config/database.js";
import { inTransaction } from "../db/transaction.js";
import { recordChange, suggestionSnapshot, type Changer } from "./adminChangeService.js";
import { HttpError } from "../utils/httpError.js";

export type SuggestionType = "missing_stop" | "missing_route" | "wrong_stop" | "wrong_route" | "other";

export type Suggestion = {
  id: string;
  type: SuggestionType;
  message: string;
  stop: { id: string; name: string } | null;
  route: { id: string; routeName: string; directionLabel: string } | null;
  status: "pending" | "approved" | "rejected";
  reviewerNote: string | null;
  createdAt: Date;
  reviewedAt: Date | null;
};

/** What an admin sees. The sender's email is left out: reviewing does not need it. */
export type AdminSuggestion = Suggestion & { senderName: string };

export type NewSuggestion = {
  type: SuggestionType;
  message: string;
  stopId?: string;
  routeId?: string;
};

const COLUMNS = `
  g.id, g.type, g.message, g.status,
         g.reviewer_note AS "reviewerNote", g.created_at AS "createdAt", g.reviewed_at AS "reviewedAt",
         CASE WHEN s.id IS NOT NULL THEN json_build_object('id', s.id::text, 'name', s.name) END AS stop,
         CASE WHEN r.id IS NOT NULL THEN json_build_object(
           'id', r.id::text, 'routeName', r.route_name, 'directionLabel', r.direction_label) END AS route`;
const TABLES = `
  suggestions g
  LEFT JOIN stops s ON s.id = g.stop_id
  LEFT JOIN routes r ON r.id = g.route_id`;

const SELECT_SUGGESTION = `SELECT ${COLUMNS} FROM ${TABLES}`;
const SELECT_FOR_ADMIN = `
  SELECT ${COLUMNS}, u.display_name AS "senderName"
  FROM ${TABLES} JOIN users u ON u.id = g.user_id`;

export async function createSuggestion(userId: string, input: NewSuggestion): Promise<Suggestion> {
  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO suggestions (user_id, type, message, stop_id, route_id)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [userId, input.type, input.message, input.stopId ?? null, input.routeId ?? null],
  );
  const { rows } = await pool.query<Suggestion>(`${SELECT_SUGGESTION} WHERE g.id = $1`, [
    inserted.rows[0]!.id,
  ]);
  return rows[0]!;
}

/** Only this user's own suggestions, newest first. */
export async function listSuggestions(
  userId: string,
  limit: number,
  offset: number,
): Promise<{ total: number; suggestions: Suggestion[] }> {
  const count = await pool.query<{ total: number }>(
    "SELECT count(*)::int AS total FROM suggestions WHERE user_id = $1",
    [userId],
  );
  const { rows } = await pool.query<Suggestion>(
    `${SELECT_SUGGESTION} WHERE g.user_id = $1
     ORDER BY g.created_at DESC, g.id DESC LIMIT $2 OFFSET $3`,
    [userId, limit, offset],
  );
  return { total: count.rows[0]!.total, suggestions: rows };
}

/** Everyone's suggestions with one status: waiting ones oldest first, reviewed ones latest first. */
export async function listForReview(
  status: Suggestion["status"],
  limit: number,
  offset: number,
): Promise<{ total: number; suggestions: AdminSuggestion[] }> {
  const count = await pool.query<{ total: number }>(
    "SELECT count(*)::int AS total FROM suggestions WHERE status = $1",
    [status],
  );
  const order = status === "pending" ? "g.created_at, g.id" : "g.reviewed_at DESC, g.id DESC";
  const { rows } = await pool.query<AdminSuggestion>(
    `${SELECT_FOR_ADMIN} WHERE g.status = $1 ORDER BY ${order} LIMIT $2 OFFSET $3`,
    [status, limit, offset],
  );
  return { total: count.rows[0]!.total, suggestions: rows };
}

/** Records a decision. It never changes stops or routes. */
export function reviewSuggestion(
  id: string,
  by: Changer & { id: string },
  decision: "approved" | "rejected",
  note: string | null,
): Promise<AdminSuggestion> {
  return inTransaction(async (client) => {
    // "status = 'pending'" makes the database pick one winner if two admins
    // decide at the same moment.
    const updated = await client.query(
      `UPDATE suggestions
       SET status = $2, reviewer_note = $3, reviewed_by = $4, reviewed_at = now()
       WHERE id = $1 AND status = 'pending'`,
      [id, decision, note, by.id],
    );
    const { rows } = await client.query<AdminSuggestion>(`${SELECT_FOR_ADMIN} WHERE g.id = $1`, [id]);
    const suggestion = rows[0];
    if (!suggestion) throw new HttpError(404, "SUGGESTION_NOT_FOUND", "Suggestion not found");
    if (updated.rowCount === 0) {
      throw new HttpError(409, "ALREADY_REVIEWED", "This suggestion has already been reviewed");
    }
    await recordChange(client, {
      by,
      subject: "suggestion",
      subjectId: id,
      action: decision,
      before: suggestionSnapshot({ ...suggestion, status: "pending", reviewerNote: null }),
      after: suggestionSnapshot(suggestion),
    });
    return suggestion;
  });
}
