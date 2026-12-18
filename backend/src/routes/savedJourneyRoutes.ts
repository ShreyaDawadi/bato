import { Router } from "express";
import { deleteSavedJourney, getSavedJourneys, putSavedJourney } from "../controllers/savedJourneyController.js";
import { noStore } from "../middleware/noStore.js";
import { requireAuth } from "../middleware/requireAuth.js";

export const savedJourneyRouter = Router();
savedJourneyRouter.use(noStore, requireAuth);
savedJourneyRouter.get("/", getSavedJourneys);
savedJourneyRouter.put("/:fromStopId/:toStopId", putSavedJourney);
savedJourneyRouter.delete("/:fromStopId/:toStopId", deleteSavedJourney);
