/**
 * Links sent by email: to confirm an address, and to choose a new password.
 * Each holds a random token that works once and for a limited time.
 */
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "../config/database.js";
import { inTransaction } from "../db/transaction.js";
import { HttpError } from "../utils/httpError.js";
import { hashPassword, hashToken, USER_COLUMNS, type User } from "./authService.js";
import { inBackground, sendEmail } from "./emailService.js";
import { EMAIL_TEXT, pageIn, type Language } from "./emailText.js";

type Purpose = "verify_email" | "reset_password";
const HOURS: Record<Purpose, number> = { verify_email: 24, reset_password: 1 };

const invalidLink = () => new HttpError(400, "LINK_INVALID", "This link is unknown, used or too old");

async function createToken(userId: string, purpose: Purpose): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  // Tidy up this person's old links while we are here.
  await pool.query("DELETE FROM account_tokens WHERE user_id = $1 AND expires_at <= now()", [userId]);
  await pool.query(
    `INSERT INTO account_tokens (token_hash, user_id, purpose, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(hours => $4))`,
    [hashToken(token), userId, purpose, HOURS[purpose]],
  );
  return token;
}

/** Uses up a token and the person's other links of the same kind. Returns the user's id. */
async function consumeToken(client: PoolClient, token: string, purpose: Purpose): Promise<string> {
  // Deleting and checking in one statement: of two requests at once, one wins.
  const { rows } = await client.query<{ userId: string }>(
    `DELETE FROM account_tokens t USING users u
     WHERE t.token_hash = $1 AND t.purpose = $2 AND t.expires_at > now()
       AND u.id = t.user_id AND u.is_active
     RETURNING t.user_id AS "userId"`,
    [hashToken(token), purpose],
  );
  const userId = rows[0]?.userId;
  if (!userId) throw invalidLink();
  await client.query("DELETE FROM account_tokens WHERE user_id = $1 AND purpose = $2", [userId, purpose]);
  return userId;
}

// The token comes after "#", a part of the address that browsers keep to
// themselves, so it does not end up in server logs.

/** An email in the user's language, with a link to a page in the same language. */
function linkEmail(to: string, language: Language, kind: "verify" | "verifyNew" | "reset" | "changed", path: string) {
  const { subject, before, label, after } = EMAIL_TEXT[language][kind];
  return sendEmail({ to, language, subject, before, link: { label, path: pageIn(language, path) }, after });
}

/** An email without a link, in the user's language. */
export function noticeEmail(to: string, language: Language, kind: "emailChanged" | "deleted") {
  return sendEmail({ to, language, ...EMAIL_TEXT[language][kind] });
}

export async function sendVerification(
  user: Pick<User, "id" | "email" | "language">,
  kind: "verify" | "verifyNew" = "verify",
): Promise<void> {
  const token = await createToken(user.id, "verify_email");
  await linkEmail(user.email, user.language, kind, `/verify-email#${token}`);
}

/** Tells the user that their password was changed, with a way to choose another. */
export const passwordChangedEmail = (user: Pick<User, "email" | "language">) =>
  linkEmail(user.email, user.language, "changed", "/forgot-password");

/**
 * Moves the account to another address, which must be confirmed again. Links
 * sent to the old address stop working, and the old address is told.
 */
export async function changeEmail(user: User, email: string): Promise<User> {
  if (email === user.email) return user;
  const changed = await inTransaction(async (client) => {
    const { rows } = await client.query<User>(
      `UPDATE users AS u SET email = $2, email_verified_at = NULL
       WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM users WHERE email = $2)
       RETURNING ${USER_COLUMNS}`,
      [user.id, email],
    ).catch((error: { code?: string }) => {
      // Two changes to one address at the same time: the unique index decides.
      if (error.code === "23505") return { rows: [] };
      throw error;
    });
    if (!rows[0]) throw new HttpError(409, "EMAIL_TAKEN", "An account with this email already exists");
    await client.query("DELETE FROM account_tokens WHERE user_id = $1", [user.id]);
    return rows[0];
  });
  inBackground(sendVerification(changed, "verifyNew"));
  inBackground(noticeEmail(user.email, user.language, "emailChanged"));
  return changed;
}

export async function verifyEmail(token: string): Promise<void> {
  await inTransaction(async (client) => {
    const userId = await consumeToken(client, token, "verify_email");
    await client.query("UPDATE users SET email_verified_at = coalesce(email_verified_at, now()) WHERE id = $1", [
      userId,
    ]);
  });
}

/** Does nothing when no active account has this email. The caller must not reveal which it was. */
export async function sendPasswordReset(email: string): Promise<void> {
  const { rows } = await pool.query<{ id: string; language: Language }>(
    "SELECT id, language FROM users WHERE email = $1 AND is_active",
    [email],
  );
  if (!rows[0]) return;
  const token = await createToken(rows[0].id, "reset_password");
  await linkEmail(email, rows[0].language, "reset", `/reset-password#${token}`);
}

/** Changes the password and logs out every device. Returns the account's email. */
export async function resetPassword(token: string, password: string): Promise<string> {
  // Hashing is expensive on purpose, so do not do it for an invented token.
  const known = await pool.query(
    "SELECT 1 FROM account_tokens WHERE token_hash = $1 AND purpose = 'reset_password' AND expires_at > now()",
    [hashToken(token)],
  );
  if (known.rowCount === 0) throw invalidLink();
  const passwordHash = await hashPassword(password);

  const { email, language } = await inTransaction(async (client) => {
    const userId = await consumeToken(client, token, "reset_password");
    await client.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
    // Opening the link also proves that the address is theirs.
    const { rows } = await client.query<{ email: string; language: Language }>(
      `UPDATE users SET password_hash = $2, email_verified_at = coalesce(email_verified_at, now())
       WHERE id = $1 RETURNING email, language`,
      [userId, passwordHash],
    );
    return rows[0]!;
  });
  inBackground(linkEmail(email, language, "changed", "/forgot-password"));
  return email;
}
