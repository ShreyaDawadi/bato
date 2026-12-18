/**
 * CSRF protection.
 *
 * In a CSRF attack another website makes your browser send a request to Bato,
 * and the browser attaches your login cookie. Browsers state which site a
 * changing request comes from in the Origin header, and page scripts cannot
 * fake it, so we only accept our own origins. SameSite=Lax on the cookie is
 * a second layer.
 */
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { HttpError } from "../utils/httpError.js";
import { readSessionToken } from "../utils/sessionCookie.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.headers.origin;
  // Tools such as curl send no Origin. That is fine unless a login is attached.
  const allowed = origin ? env.CORS_ORIGINS.includes(origin) : readSessionToken(req) === null;
  if (!allowed) throw new HttpError(403, "CSRF_REJECTED", "Request came from an unknown website");
  next();
}
