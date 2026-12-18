import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { getSuggestions, postSuggestion } from "../controllers/suggestionController.js";
import { noStore } from "../middleware/noStore.js";
import { currentUser, requireAuth, requireVerifiedEmail } from "../middleware/requireAuth.js";

/** 10 saved suggestions per user per day. Refused ones do not count. */
const suggestionLimit = rateLimit({
  windowMs: 24 * 60 * 60_000,
  limit: 10,
  skipFailedRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (_req, res) => currentUser(res).id,
  message: { error: { code: "RATE_LIMITED", message: "You can send 10 suggestions a day" } },
});

export const suggestionRouter = Router();
suggestionRouter.use(noStore, requireAuth);
suggestionRouter.get("/", getSuggestions);
suggestionRouter.post("/", requireVerifiedEmail, suggestionLimit, postSuggestion);
