/** Reading and writing the login cookie. */
import type { CookieOptions, Request, Response } from "express";
import { env } from "../config/env.js";
import { SESSION_DAYS } from "../services/authService.js";

const isProduction = env.NODE_ENV === "production";

// Browsers only accept a "__Host-" cookie over HTTPS and for this exact host,
// so another subdomain cannot plant one. It needs HTTPS, hence production only.
export const SESSION_COOKIE = isProduction ? "__Host-bato_session" : "bato_session";

const options: CookieOptions = {
  httpOnly: true, // page scripts cannot read it
  secure: isProduction, // HTTPS only
  sameSite: "lax", // not sent with POST requests from other sites
  path: "/",
};

export function readSessionToken(req: Request): string | null {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [name, value] = part.trim().split("=", 2);
    if (name === SESSION_COOKIE && value) return value;
  }
  return null;
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, { ...options, maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, options);
}
