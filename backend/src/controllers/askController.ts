import type { Request, Response } from "express";
import { z } from "zod";
import { askForJourney } from "../services/askService.js";
import { lineSchema } from "../utils/validation.js";

const askSchema = z.object({ question: lineSchema(1, 200) });

/**
 * POST /api/v1/ask. Nothing is saved: it is a POST so that the question is in the
 * body, not in a web address that servers write to their logs.
 */
export async function postQuestion(req: Request, res: Response): Promise<void> {
  res.json(await askForJourney(askSchema.parse(req.body).question));
}
