/**
 * Extra limits against password guessing, on top of the general API limit.
 * Counters live in memory: they reset on restart and are per server process.
 */
import type { Request } from "express";
import { rateLimit } from "express-rate-limit";
import { currentUser } from "./requireAuth.js";
import { visitorAddress } from "./visitorAddress.js";

const shared = {
  windowMs: 15 * 60_000,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many attempts, please try again later" } },
} as const;

const emailIn = (req: Request) => {
  const email: unknown = req.body?.email;
  return typeof email === "string" ? email.trim().toLowerCase() : "";
};
const accountKey = (req: Request, email: string) => `${visitorAddress(req)}|${email}`;

/** 10 wrong passwords per account from one address. Successful logins do not count. */
export const loginAccountLimit = rateLimit({
  ...shared,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => accountKey(req, emailIn(req)),
});

/** After choosing a new password, earlier wrong guesses must not keep the person out. */
export const clearLoginFailures = async (req: Request, email: string): Promise<void> =>
  loginAccountLimit.resetKey(accountKey(req, email));

/** 100 failed logins from one address, across all accounts. */
export const loginAddressLimit = rateLimit({
  ...shared,
  limit: 100,
  skipSuccessfulRequests: true,
  keyGenerator: visitorAddress,
});

/** 30 sign-up attempts from one address. */
export const registerLimit = rateLimit({ ...shared, limit: 30, keyGenerator: visitorAddress });

/** 30 uses of links from emails, or requests for one, from one address. */
export const linkLimit = rateLimit({ ...shared, limit: 30, keyGenerator: visitorAddress });

/**
 * 10 wrong passwords per account for changes that ask for it again, so that a
 * stolen login cannot be used to guess the password behind it.
 */
export const passwordCheckLimit = rateLimit({
  ...shared,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (_req, res) => currentUser(res).id,
});

/** 5 emails an hour to one address, so nobody can use Bato to flood a mailbox. */
export const resetEmailLimit = rateLimit({ ...shared, windowMs: 60 * 60_000, limit: 5, keyGenerator: emailIn });
export const verificationEmailLimit = rateLimit({
  ...shared,
  windowMs: 60 * 60_000,
  limit: 5,
  keyGenerator: (_req, res) => currentUser(res).id,
});
