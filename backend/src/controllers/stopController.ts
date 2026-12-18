import type { Request, Response } from "express";
import { z } from "zod";
import { searchStops } from "../services/stopService.js";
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
