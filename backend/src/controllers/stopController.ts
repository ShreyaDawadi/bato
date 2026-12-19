import type { Request, Response } from "express";
import { z } from "zod";
import { findNearbyStops, searchStops } from "../services/stopService.js";
import { searchTextSchema } from "../utils/validation.js";

const searchSchema = z.object({
  q: searchTextSchema,
  limit: z.coerce.number().int().min(1).max(20).default(8),
});

/** GET /api/v1/stops?q=...&limit=... — stop autocomplete. */
export async function getStops(req: Request, res: Response): Promise<void> {
  const { q, limit } = searchSchema.parse(req.query);
  res.json({ stops: await searchStops(q, limit) });
}

const nearbySchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

/**
 * POST /api/v1/stops/nearby. Nothing is saved: it is a POST so that a person's
 * position is in the body, not in a web address that servers write to their logs.
 */
export async function postNearbyStops(req: Request, res: Response): Promise<void> {
  res.json({ stops: await findNearbyStops(nearbySchema.parse(req.body), 5) });
}
