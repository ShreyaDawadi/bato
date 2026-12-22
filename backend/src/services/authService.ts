/**
 * Accounts and sessions.
 *
 * Passwords are hashed with Argon2id, which is deliberately slow and uses a
 * lot of memory, so guessing from a stolen database is expensive.
 * A session is a long random token. The browser keeps the token in a cookie;
 * the database keeps only its hash.
 */
import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import { pool } from "../config/database.js";
import { HttpError } from "../utils/httpError.js";
import type { Language } from "./emailText.js";

export const SESSION_DAYS = 30;

// Settings recommended by the OWASP Password Storage Cheat Sheet.
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456, // KiB, about 19 MB
  timeCost: 2,
  parallelism: 1,
} as const;

// Checked when an email is unknown, so that case takes as long as a wrong
// password and response time does not reveal who has an account.
const dummyHash = argon2.hash(randomBytes(32), ARGON2_OPTIONS);

export type User = {
  id: string;
  email: string;
  displayName: string;
  role: "user" | "admin";
  emailVerified: boolean;
  /** Of the emails Bato sends. */
  language: Language;
  /** The longest single walk in journey results. */
  maxWalkMeters: number;
};
export type Preferences = Partial<Pick<User, "language" | "maxWalkMeters">>;
export type Login = { user: User; token: string };

export const USER_COLUMNS = `u.id, u.email, u.display_name AS "displayName", u.role,
  u.email_verified_at IS NOT NULL AS "emailVerified", u.language, u.max_walk_meters AS "maxWalkMeters"`;

/** The same visible text can be typed as different Unicode characters; make them equal. */
const normalizePassword = (password: string) => password.normalize("NFKC");
export const hashPassword = (password: string) => argon2.hash(normalizePassword(password), ARGON2_OPTIONS);
export const hashToken = (token: string) => createHash("sha256").update(token).digest();

async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  // Tidy up this person's old sessions while we are here.
  await pool.query("DELETE FROM sessions WHERE user_id = $1 AND expires_at <= now()", [userId]);
  await pool.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(days => $3))`,
    [hashToken(token), userId, SESSION_DAYS],
  );
  return token;
}

/** email must already be lower case. */
export async function register(input: {
  email: string;
  password: string;
  displayName: string;
  language: Language;
}): Promise<Login> {
  const passwordHash = await hashPassword(input.password);
  // ON CONFLICT lets the database decide, even if two sign-ups arrive together.
  const { rows } = await pool.query<User>(
    `INSERT INTO users AS u (email, display_name, password_hash, language) VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING
     RETURNING ${USER_COLUMNS}`,
    [input.email, input.displayName, passwordHash, input.language],
  );
  const user = rows[0];
  if (!user) throw new HttpError(409, "EMAIL_TAKEN", "An account with this email already exists");
  return { user, token: await createSession(user.id) };
}

export async function login(email: string, password: string): Promise<Login> {
  const { rows } = await pool.query<User & { passwordHash: string }>(
    `SELECT ${USER_COLUMNS}, u.password_hash AS "passwordHash"
     FROM users u WHERE u.email = $1 AND u.is_active`,
    [email],
  );
  const found = rows[0];
  const matches = await argon2.verify(
    found?.passwordHash ?? (await dummyHash),
    normalizePassword(password),
  );
  // One message for every case, so it does not reveal which emails exist.
  if (!found || !matches) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
  }
  const { passwordHash: _secret, ...user } = found;
  return { user, token: await createSession(user.id) };
}

/** Returns null when the session is unknown or expired, or the account is inactive. */
export async function getSessionUser(token: string): Promise<User | null> {
  const { rows } = await pool.query<User>(
    `SELECT ${USER_COLUMNS}
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND u.is_active`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

/** Changes only the preferences that are given. */
export async function updatePreferences(userId: string, preferences: Preferences): Promise<User> {
  const { rows } = await pool.query<User>(
    `UPDATE users AS u SET language = coalesce($2, language), max_walk_meters = coalesce($3, max_walk_meters)
     WHERE id = $1 RETURNING ${USER_COLUMNS}`,
    [userId, preferences.language ?? null, preferences.maxWalkMeters ?? null],
  );
  return rows[0]!;
}

/** Refuses with 403 unless this is the user's password. For changes that need it again. */
export async function checkPassword(userId: string, password: string): Promise<void> {
  const { rows } = await pool.query<{ passwordHash: string }>(
    `SELECT password_hash AS "passwordHash" FROM users WHERE id = $1`,
    [userId],
  );
  if (!rows[0] || !(await argon2.verify(rows[0].passwordHash, normalizePassword(password)))) {
    throw new HttpError(403, "PASSWORD_INCORRECT", "The password is incorrect");
  }
}

/** Ends every session of the user but this one. Returns how many were ended. */
export async function endOtherSessions(userId: string, keepToken: string): Promise<number> {
  const { rowCount } = await pool.query("DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2", [
    userId,
    hashToken(keepToken),
  ]);
  return rowCount ?? 0;
}

/** A new password after the current one; other devices are logged out, this one stays. */
export async function changePassword(userId: string, keepToken: string, current: string, next: string) {
  await checkPassword(userId, current);
  await pool.query("UPDATE users SET password_hash = $2 WHERE id = $1", [userId, await hashPassword(next)]);
  await endOtherSessions(userId, keepToken);
  // A reset link sent earlier must not undo this.
  await pool.query("DELETE FROM account_tokens WHERE user_id = $1 AND purpose = 'reset_password'", [userId]);
}

/** Deletes the account with everything that belongs to it. Reviews by an admin stay, without their name. */
export async function deleteAccount(userId: string): Promise<void> {
  await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

export async function endSession(token: string): Promise<void> {
  await pool.query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
}
