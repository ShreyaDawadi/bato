/**
 * The address of the person using Bato, for the limits per address.
 *
 * Visitors reach the API through the website's server, so the connection itself
 * always comes from that server. The website (frontend/src/proxy.ts) therefore
 * passes the visitor's address on. Anyone can send such a header to the API
 * directly, so it only counts together with the secret both servers share.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { NextFunction, Request, Response } from "express";
import { ipKeyGenerator } from "express-rate-limit";
import { env } from "../config/env.js";

const hash = (text: string) => createHash("sha256").update(text).digest();
const secretHash = env.PROXY_SECRET ? hash(env.PROXY_SECRET) : null;

/** Hashes have equal lengths, which the constant-time comparison needs. */
const fromWebsite = (req: Request): boolean =>
  secretHash !== null && timingSafeEqual(hash(req.get("x-bato-proxy-secret") ?? ""), secretHash);

/** One key per visitor. An IPv6 visitor owns a whole block of addresses, which counts as one. */
export function visitorAddress(req: Request): string {
  const passedOn = req.get("x-bato-visitor-address") ?? "";
  const address = isIP(passedOn) && fromWebsite(req) ? passedOn : req.ip;
  return ipKeyGenerator(address ?? "unknown");
}

let warned = false;
/** With different secrets everything seems to work, but all visitors share one limit. So say it, once. */
export function warnAboutProxySecret(req: Request, _res: Response, next: NextFunction): void {
  if (!warned && secretHash && req.get("x-bato-visitor-address") && !fromWebsite(req)) {
    warned = true;
    console.warn("[bato-api] a visitor's address was ignored: is PROXY_SECRET the same for the website and the API?");
  }
  next();
}
