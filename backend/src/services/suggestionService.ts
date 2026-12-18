/** Suggestions from users. They wait for review and never change transport data. */
import { pool } from "../config/database.js";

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

export type NewSuggestion = {
  type: SuggestionType;
  message: string;
  stopId?: string;
  routeId?: string;
};

const SELECT_SUGGESTION = `
  SELECT g.id, g.type, g.message, g.status,
         g.reviewer_note AS "reviewerNote", g.created_at AS "createdAt", g.reviewed_at AS "reviewedAt",
         CASE WHEN s.id IS NOT NULL THEN json_build_object('id', s.id::text, 'name', s.name) END AS stop,
         CASE WHEN r.id IS NOT NULL THEN json_build_object(
           'id', r.id::text, 'routeName', r.route_name, 'directionLabel', r.direction_label) END AS route
  FROM suggestions g
  LEFT JOIN stops s ON s.id = g.stop_id
  LEFT JOIN routes r ON r.id = g.route_id`;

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
