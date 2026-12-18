/**
 * Extra limits against password guessing, on top of the general API limit.
 * Counters live in memory: they reset on restart and are per server process.
 */
import type { Request } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";

const shared = {
  windowMs: 15 * 60_000,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many attempts, please try again later" } },
} as const;

const address = (req: Request) => ipKeyGenerator(req.ip ?? "unknown");

/** 10 wrong passwords per account from one address. Successful logins do not count. */
export const loginAccountLimit = rateLimit({
  ...shared,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const email: unknown = req.body?.email;
    return `${address(req)}|${typeof email === "string" ? email.trim().toLowerCase() : ""}`;
  },
});

/** 100 failed logins from one address, across all accounts. */
export const loginAddressLimit = rateLimit({
  ...shared,
  limit: 100,
  skipSuccessfulRequests: true,
  keyGenerator: address,
});

/** 30 sign-up attempts from one address. */
export const registerLimit = rateLimit({ ...shared, limit: 30, keyGenerator: address });
