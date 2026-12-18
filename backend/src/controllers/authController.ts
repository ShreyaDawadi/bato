import type { Request, Response } from "express";
import { z } from "zod";
import * as auth from "../services/authService.js";
import { clearSessionCookie, readSessionToken, setSessionCookie } from "../utils/sessionCookie.js";

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());

const registerSchema = z.object({
  email,
  // Length matters more than symbols, so there are no "one capital, one digit" rules.
  password: z.string().min(10).max(128),
  displayName: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^\P{Cc}*$/u, "Must not contain control characters"),
});
const loginSchema = z.object({ email, password: z.string().min(1).max(128) });

/** Starts the new session and ends the one this browser had before, if any. */
async function startSession(req: Request, res: Response, { token }: auth.Login): Promise<void> {
  const previous = readSessionToken(req);
  if (previous) await auth.endSession(previous);
  setSessionCookie(res, token);
}

/** POST /api/v1/auth/register — creates an account and logs in. */
export async function postRegister(req: Request, res: Response): Promise<void> {
  const result = await auth.register(registerSchema.parse(req.body));
  await startSession(req, res, result);
  res.status(201).json({ user: result.user });
}

/** POST /api/v1/auth/login */
export async function postLogin(req: Request, res: Response): Promise<void> {
  const { email, password } = loginSchema.parse(req.body);
  const result = await auth.login(email, password);
  await startSession(req, res, result);
  res.json({ user: result.user });
}

/** POST /api/v1/auth/logout — also succeeds when nobody is logged in. */
export async function postLogout(req: Request, res: Response): Promise<void> {
  const token = readSessionToken(req);
  if (token) await auth.endSession(token);
  clearSessionCookie(res);
  res.status(204).end();
}

/** GET /api/v1/auth/me — the logged-in user, or null for a guest. */
export async function getMe(req: Request, res: Response): Promise<void> {
  const token = readSessionToken(req);
  res.json({ user: token ? await auth.getSessionUser(token) : null });
}
