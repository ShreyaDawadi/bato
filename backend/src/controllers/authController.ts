import type { Request, Response } from "express";
import { z } from "zod";
import { clearLoginFailures } from "../middleware/authRateLimits.js";
import { currentUser } from "../middleware/requireAuth.js";
import * as links from "../services/accountLinkService.js";
import * as auth from "../services/authService.js";
import { MAX_WALK_METERS } from "../services/journeyService.js";
import { inBackground } from "../services/emailService.js";
import { HttpError } from "../utils/httpError.js";
import { clearSessionCookie, readSessionToken, setSessionCookie } from "../utils/sessionCookie.js";

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());

// Length matters more than symbols, so there are no "one capital, one digit" rules.
const newPassword = z.string().min(10).max(128);
const linkToken = z.string().regex(/^[\w-]{43}$/);

const registerSchema = z.object({
  email,
  password: newPassword,
  displayName: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^\P{Cc}*$/u, "Must not contain control characters"),
  // The language of the page the account is made on, for its emails.
  language: z.enum(["en", "ne"]).default("en"),
});
const preferencesSchema = z
  .strictObject({
    language: z.enum(["en", "ne"]),
    maxWalkMeters: z.number().int().min(0).max(MAX_WALK_METERS),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Send at least one preference");
const loginSchema = z.object({ email, password: z.string().min(1).max(128) });
const currentPassword = z.string().min(1).max(128);
const changePasswordSchema = z.strictObject({ currentPassword, newPassword });
const changeEmailSchema = z.strictObject({ password: currentPassword, email });
const deleteAccountSchema = z.strictObject({ password: currentPassword });

/** The token of this request's own login; requireAuth has checked that there is one. */
const thisSession = (req: Request) => readSessionToken(req)!;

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
  // The account works without it, so a mail server problem must not stop a sign-up.
  inBackground(links.sendVerification(result.user));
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

/** PATCH /api/v1/auth/me — changes the logged-in user's preferences. */
export async function patchMe(req: Request, res: Response): Promise<void> {
  const preferences = preferencesSchema.parse(req.body);
  res.json({ user: await auth.updatePreferences(currentUser(res).id, preferences) });
}

/** POST /api/v1/auth/password — a new password; other devices are logged out. */
export async function postChangePassword(req: Request, res: Response): Promise<void> {
  const { currentPassword: current, newPassword: next } = changePasswordSchema.parse(req.body);
  const user = currentUser(res);
  await auth.changePassword(user.id, thisSession(req), current, next);
  inBackground(links.passwordChangedEmail(user));
  res.status(204).end();
}

/** POST /api/v1/auth/logout-others — ends every login of this account but this one. */
export async function postLogoutOthers(req: Request, res: Response): Promise<void> {
  res.json({ loggedOut: await auth.endOtherSessions(currentUser(res).id, thisSession(req)) });
}

/** PUT /api/v1/auth/email — another address, to be confirmed again. */
export async function putEmail(req: Request, res: Response): Promise<void> {
  const input = changeEmailSchema.parse(req.body);
  const user = currentUser(res);
  await auth.checkPassword(user.id, input.password);
  res.json({ user: await links.changeEmail(user, input.email) });
}

/** POST /api/v1/auth/delete-account — deletes the account and everything that belongs to it. */
export async function postDeleteAccount(req: Request, res: Response): Promise<void> {
  const { password } = deleteAccountSchema.parse(req.body);
  const user = currentUser(res);
  await auth.checkPassword(user.id, password);
  await auth.deleteAccount(user.id);
  clearSessionCookie(res);
  inBackground(links.noticeEmail(user.email, user.language, "deleted"));
  res.status(204).end();
}

/** POST /api/v1/auth/verify-email — works without a login, e.g. when the link is opened on a phone. */
export async function postVerifyEmail(req: Request, res: Response): Promise<void> {
  const { token } = z.object({ token: linkToken }).parse(req.body);
  await links.verifyEmail(token);
  res.status(204).end();
}

/** POST /api/v1/auth/verify-email/resend */
export async function postResendVerification(_req: Request, res: Response): Promise<void> {
  const user = currentUser(res);
  if (!user.emailVerified) {
    await links.sendVerification(user).catch((error: unknown) => {
      console.error("[email] could not be sent:", error);
      throw new HttpError(503, "EMAIL_UNAVAILABLE", "The email could not be sent");
    });
  }
  res.status(204).end();
}

/**
 * POST /api/v1/auth/forgot-password
 * Answers before looking for the account, so neither the answer nor the time
 * it takes tells whether one exists.
 */
export function postForgotPassword(req: Request, res: Response): void {
  const input = z.object({ email }).parse(req.body);
  res.status(204).end();
  inBackground(links.sendPasswordReset(input.email));
}

/** POST /api/v1/auth/reset-password */
export async function postResetPassword(req: Request, res: Response): Promise<void> {
  const { token, password } = z.object({ token: linkToken, password: newPassword }).parse(req.body);
  const email = await links.resetPassword(token, password);
  await clearLoginFailures(req, email);
  clearSessionCookie(res);
  res.status(204).end();
}
