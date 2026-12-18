import type { Request, Response } from "express";
import { z } from "zod";
import { currentUser } from "../middleware/requireAuth.js";
import { getRoute } from "../services/routeService.js";
import { getActiveStop } from "../services/stopService.js";
import { createSuggestion, listSuggestions } from "../services/suggestionService.js";
import { HttpError } from "../utils/httpError.js";
import { idSchema } from "../utils/validation.js";

const message = z
  .string()
  .trim()
  .min(10)
  .max(2000)
  // Line breaks and tabs are fine; other control characters are not.
  .regex(/^(?:\P{Cc}|[\n\r\t])*$/u, "Must not contain control characters");

// The type decides which other fields are required. strictObject refuses
// extra fields, e.g. a routeId on a "wrong_stop" report.
const createSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.enum(["missing_stop", "missing_route", "other"]), message }),
  z.strictObject({ type: z.literal("wrong_stop"), message, stopId: idSchema }),
  z.strictObject({ type: z.literal("wrong_route"), message, routeId: idSchema }),
]);

const listSchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});

/** POST /api/v1/suggestions */
export async function postSuggestion(req: Request, res: Response): Promise<void> {
  const input = createSchema.parse(req.body);
  if (input.type === "wrong_stop" && !(await getActiveStop(input.stopId))) {
    throw new HttpError(404, "STOP_NOT_FOUND", "Stop not found", { field: "stopId" });
  }
  if (input.type === "wrong_route" && !(await getRoute(input.routeId))) {
    throw new HttpError(404, "ROUTE_NOT_FOUND", "Route not found", { field: "routeId" });
  }
  res.status(201).json({ suggestion: await createSuggestion(currentUser(res).id, input) });
}

/** GET /api/v1/suggestions — the logged-in user's own suggestions. */
export async function getSuggestions(req: Request, res: Response): Promise<void> {
  const { limit, offset } = listSchema.parse(req.query);
  const { total, suggestions } = await listSuggestions(currentUser(res).id, limit, offset);
  res.json({ total, limit, offset, suggestions });
}
