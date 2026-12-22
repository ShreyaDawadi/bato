import type { Request, Response } from "express";
import { z } from "zod";
import { listChanges } from "../services/adminChangeService.js";
import { idSchema } from "../utils/validation.js";

const listSchema = z
  .object({
    subject: z.enum(["stop", "route", "suggestion", "user"]).optional(),
    subjectId: idSchema.optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    offset: z.coerce.number().int().min(0).max(100_000).default(0),
  })
  // An id alone could belong to a stop or a route.
  .refine((query) => query.subjectId === undefined || query.subject !== undefined, {
    message: "subjectId needs subject",
    path: ["subjectId"],
  });

/** GET /api/v1/admin/changes?subject=&subjectId=&limit=&offset= */
export async function getChanges(req: Request, res: Response): Promise<void> {
  const { limit, offset, ...filter } = listSchema.parse(req.query);
  const { total, changes } = await listChanges(filter, limit, offset);
  res.json({ total, limit, offset, changes });
}
