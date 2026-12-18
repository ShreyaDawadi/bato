import type { Request, Response } from "express";
import { z } from "zod";
import { currentUser } from "../middleware/requireAuth.js";
import { listForReview, reviewSuggestion } from "../services/suggestionService.js";
import { idSchema, longTextSchema } from "../utils/validation.js";

const listSchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).default("pending"),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});

const reviewSchema = z.strictObject({
  decision: z.enum(["approved", "rejected"]),
  note: longTextSchema.max(1000).optional(),
});

/** GET /api/v1/admin/suggestions?status=&limit=&offset= */
export async function getSuggestionsForReview(req: Request, res: Response): Promise<void> {
  const { status, limit, offset } = listSchema.parse(req.query);
  const { total, suggestions } = await listForReview(status, limit, offset);
  res.json({ total, limit, offset, suggestions });
}

/** POST /api/v1/admin/suggestions/:id/review */
export async function postReview(req: Request, res: Response): Promise<void> {
  const { id } = z.object({ id: idSchema }).parse(req.params);
  const { decision, note } = reviewSchema.parse(req.body);
  // An empty note means no note.
  const suggestion = await reviewSuggestion(id, currentUser(res).id, decision, note || null);
  res.json({ suggestion });
}
