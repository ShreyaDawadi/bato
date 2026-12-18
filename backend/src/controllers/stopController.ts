import type { Request, Response } from "express";
import { z } from "zod";
import { searchStops } from "../services/stopService.js";

const searchSchema = z.object({
  q: z
    .string()
    .trim()
    .min(1)
    .max(100)
    // PostgreSQL text cannot contain a NUL character.
    .refine((value) => !value.includes("\0"), "Invalid character"),
  limit: z.coerce.number().int().min(1).max(20).default(8),
});

/** GET /api/v1/stops?q=...&limit=... — stop autocomplete. */
export async function getStops(req: Request, res: Response): Promise<void> {
  const { q, limit } = searchSchema.parse(req.query);
  res.json({ stops: await searchStops(q, limit) });
}
