import type { NextFunction, Request, Response } from "express";
import { getSessionUser, type User } from "../services/authService.js";
import { HttpError } from "../utils/httpError.js";
import { readSessionToken } from "../utils/sessionCookie.js";

/** Stops guests with a 401. Handlers after it can call currentUser(res). */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = readSessionToken(req);
  const user = token ? await getSessionUser(token) : null;
  if (!user) throw new HttpError(401, "LOGIN_REQUIRED", "Please log in first");
  res.locals.user = user;
  next();
}

/** Use after requireAuth. The role is read from the database on every request. */
export function requireAdmin(_req: Request, res: Response, next: NextFunction): void {
  if (currentUser(res).role !== "admin") throw new HttpError(403, "ADMIN_ONLY", "Only admins can do this");
  next();
}

/** Use after requireAuth. */
export function requireVerifiedEmail(_req: Request, res: Response, next: NextFunction): void {
  if (!currentUser(res).emailVerified) {
    throw new HttpError(403, "EMAIL_NOT_VERIFIED", "Please confirm your email address first");
  }
  next();
}

export function currentUser(res: Response): User {
  const user = res.locals.user as User | undefined;
  if (!user) throw new Error("currentUser() needs requireAuth before it");
  return user;
}

/** The logged-in admin, as the record of changes names them. */
export function changer(res: Response): { id: string; name: string } {
  const { id, displayName } = currentUser(res);
  return { id, name: displayName };
}
