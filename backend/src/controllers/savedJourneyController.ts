import type { Request, Response } from "express";
import { z } from "zod";
import { currentUser } from "../middleware/requireAuth.js";
import { listSavedJourneys, removeSavedJourney, saveJourney } from "../services/savedJourneyService.js";
import { idSchema } from "../utils/validation.js";

const paramsSchema = z.object({ fromStopId: idSchema, toStopId: idSchema });

/** GET /api/v1/saved-journeys — the logged-in user's own. */
export async function getSavedJourneys(_req: Request, res: Response): Promise<void> {
  res.json({ savedJourneys: await listSavedJourneys(currentUser(res).id) });
}

/** PUT /api/v1/saved-journeys/:fromStopId/:toStopId */
export async function putSavedJourney(req: Request, res: Response): Promise<void> {
  const { fromStopId, toStopId } = paramsSchema.parse(req.params);
  res.json({ savedJourney: await saveJourney(currentUser(res).id, fromStopId, toStopId) });
}

/** DELETE /api/v1/saved-journeys/:fromStopId/:toStopId */
export async function deleteSavedJourney(req: Request, res: Response): Promise<void> {
  const { fromStopId, toStopId } = paramsSchema.parse(req.params);
  await removeSavedJourney(currentUser(res).id, fromStopId, toStopId);
  res.status(204).end();
}
