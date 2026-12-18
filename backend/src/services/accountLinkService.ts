/**
 * Links sent by email: to confirm an address, and to choose a new password.
 * Each holds a random token that works once and for a limited time.
 */
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "../config/database.js";
import { inTransaction } from "../db/transaction.js";
import { HttpError } from "../utils/httpError.js";
import { hashPassword, hashToken, type User } from "./authService.js";
import { inBackground, sendEmail } from "./emailService.js";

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

export async function sendVerification(user: Pick<User, "id" | "email">): Promise<void> {
  const token = await createToken(user.id, "verify_email");
  await sendEmail({
    to: user.email,
    subject: "Confirm your email for Bato",
    before: "Someone created a Bato account with this email address. If it was you, please confirm the address.",
    link: { label: "Confirm my email", path: `/verify-email#${token}` },
    after: "The link works for 24 hours. If it was not you, ignore this email.",
  });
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
  const { rows } = await pool.query<{ id: string }>("SELECT id FROM users WHERE email = $1 AND is_active", [email]);
  if (!rows[0]) return;
  const token = await createToken(rows[0].id, "reset_password");
  await sendEmail({
    to: email,
    subject: "Choose a new password for Bato",
    before: "Someone asked for a new password for your Bato account. If it was you, choose one here.",
    link: { label: "Choose a new password", path: `/reset-password#${token}` },
    after: "The link works once, for 1 hour. If it was not you, ignore this email: your password stays the same.",
  });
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

  const email = await inTransaction(async (client) => {
    const userId = await consumeToken(client, token, "reset_password");
    await client.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
    // Opening the link also proves that the address is theirs.
    const { rows } = await client.query<{ email: string }>(
      `UPDATE users SET password_hash = $2, email_verified_at = coalesce(email_verified_at, now())
       WHERE id = $1 RETURNING email`,
      [userId, passwordHash],
    );
    return rows[0]!.email;
  });
  inBackground(
    sendEmail({
      to: email,
      subject: "Your Bato password was changed",
      before: "The password of your Bato account was just changed, and every device was logged out.",
      link: { label: "Choose another password", path: "/forgot-password" },
      after: "If it was you, there is nothing to do. If it was not you, choose another password now.",
    }),
  );
  return email;
}
