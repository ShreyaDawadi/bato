/**
 * Makes an account an admin, or an ordinary user again, and records who did
 * it in the record of changes. The website has no button for this on purpose:
 * only someone with access to the server can give admin rights.
 *
 * Usage (from backend/):
 *   npm run user:role -- someone@example.com admin
 *   npm run user:role -- someone@example.com user
 * On a server with the built files: npm run user:role:prod -- …
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../config/database.js";
import { COMMAND_LINE, recordChange, type Changer } from "../services/adminChangeService.js";
import { inTransaction } from "./transaction.js";

export type Role = "user" | "admin";
export type RoleResult = "changed" | "unchanged" | "not_found";

export function setRole(email: string, role: Role, by: Changer = COMMAND_LINE): Promise<RoleResult> {
  return inTransaction(async (client) => {
    const { rows } = await client.query<{ id: string; displayName: string; role: Role }>(
      `SELECT id::text, display_name AS "displayName", role FROM users WHERE email = lower($1) FOR UPDATE`,
      [email.trim()],
    );
    const user = rows[0];
    if (!user) return "not_found";
    if (user.role === role) return "unchanged";
    await client.query("UPDATE users SET role = $2 WHERE id = $1", [user.id, role]);
    const snapshot = (value: Role) => ({ email: email.trim().toLowerCase(), displayName: user.displayName, role: value });
    await recordChange(client, {
      by,
      subject: "user",
      subjectId: user.id,
      action: role === "admin" ? "made_admin" : "removed_admin",
      before: snapshot(user.role),
      after: snapshot(role),
    });
    return "changed";
  });
}

const MESSAGES: Record<RoleResult, (email: string, role: Role) => string> = {
  changed: (email, role) => (role === "admin" ? `${email} is now an admin.` : `${email} is no longer an admin.`),
  unchanged: (email, role) => (role === "admin" ? `${email} is already an admin.` : `${email} is not an admin.`),
  not_found: (email) => `No account has the email ${email}.`,
};

// Run directly from the command line.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [email, role] = process.argv.slice(2);
  if (!email || (role !== "admin" && role !== "user")) {
    console.error("Usage: npm run user:role -- <email> <admin|user>");
    process.exit(2);
  }
  setRole(email, role)
    .then(async (result) => {
      console.log(MESSAGES[result](email, role));
      await pool.end();
      if (result === "not_found") process.exit(1);
    })
    .catch(async (error) => {
      console.error(`[user:role] ${(error as Error).message}`);
      await pool.end();
      process.exit(1);
    });
}
