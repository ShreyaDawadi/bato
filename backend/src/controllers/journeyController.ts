import type { Request, Response } from "express";
import { z } from "zod";
import { findJourneys, MAX_WALK_METERS } from "../services/journeyService.js";
import { getActiveStop } from "../services/stopService.js";
import { HttpError } from "../utils/httpError.js";
import { idSchema } from "../utils/validation.js";

const searchSchema = z.object({
  from: idSchema,
  to: idSchema,
  limit: z.coerce.number().int().min(1).max(10).default(5),
  maxWalk: z.coerce.number().int().min(0).max(MAX_WALK_METERS).default(MAX_WALK_METERS),
});

/**
 * GET /api/v1/journeys?from=<stop id>&to=<stop id>&limit=...&maxWalk=<metres>
 * No journey between two known stops is a normal answer: 200 with an empty list.
 */
export async function getJourneys(req: Request, res: Response): Promise<void> {
  const { from, to, limit, maxWalk } = searchSchema.parse(req.query);
  const [fromStop, toStop] = await Promise.all([getActiveStop(from), getActiveStop(to)]);
  if (!fromStop) throw new HttpError(404, "STOP_NOT_FOUND", "Start stop not found", { field: "from" });
  if (!toStop) throw new HttpError(404, "STOP_NOT_FOUND", "Destination stop not found", { field: "to" });
  res.json({ from: fromStop, to: toStop, journeys: await findJourneys(from, to, { limit, maxWalkMeters: maxWalk }) });
}
