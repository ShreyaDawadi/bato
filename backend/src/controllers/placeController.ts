import type { Request, Response } from "express";
import { z } from "zod";
import { currentUser } from "../middleware/requireAuth.js";
import { listPlaces, removePlace, savePlace } from "../services/placeService.js";
import { idSchema, lineSchema } from "../utils/validation.js";

const paramsSchema = z.object({ stopId: idSchema });

// Home and work have no name of their own; strictObject refuses one.
const placeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.enum(["home", "work"]) }),
  z.strictObject({ kind: z.literal("other"), label: lineSchema(1, 40) }),
]);

/** GET /api/v1/places — the logged-in user's own. */
export async function getPlaces(_req: Request, res: Response): Promise<void> {
  res.json({ places: await listPlaces(currentUser(res).id) });
}

/** PUT /api/v1/places/:stopId */
export async function putPlace(req: Request, res: Response): Promise<void> {
  const { stopId } = paramsSchema.parse(req.params);
  const input = placeSchema.parse(req.body);
  res.json({ place: await savePlace(currentUser(res).id, stopId, input) });
}

/** DELETE /api/v1/places/:stopId */
export async function deletePlace(req: Request, res: Response): Promise<void> {
  const { stopId } = paramsSchema.parse(req.params);
  await removePlace(currentUser(res).id, stopId);
  res.status(204).end();
}
