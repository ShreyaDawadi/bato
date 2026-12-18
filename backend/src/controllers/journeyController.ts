import type { Request, Response } from "express";
import { z } from "zod";
import { findJourneys } from "../services/journeyService.js";
import { getActiveStop } from "../services/stopService.js";
import { HttpError } from "../utils/httpError.js";

// Ids stay text, because a BIGINT can be too large for a JavaScript number.
const stopId = z.string().regex(/^[1-9]\d{0,17}$/, "Must be a stop id");

const searchSchema = z.object({
  from: stopId,
  to: stopId,
  limit: z.coerce.number().int().min(1).max(10).default(5),
});

/**
 * GET /api/v1/journeys?from=<stop id>&to=<stop id>&limit=...
 * No journey between two known stops is a normal answer: 200 with an empty list.
 */
export async function getJourneys(req: Request, res: Response): Promise<void> {
  const { from, to, limit } = searchSchema.parse(req.query);
  const [fromStop, toStop] = await Promise.all([getActiveStop(from), getActiveStop(to)]);
  if (!fromStop) throw new HttpError(404, "STOP_NOT_FOUND", "Start stop not found", { field: "from" });
  if (!toStop) throw new HttpError(404, "STOP_NOT_FOUND", "Destination stop not found", { field: "to" });
  res.json({ from: fromStop, to: toStop, journeys: await findJourneys(from, to, { limit }) });
}
