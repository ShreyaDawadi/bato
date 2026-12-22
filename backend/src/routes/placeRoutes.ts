import { Router } from "express";
import { deletePlace, getPlaces, putPlace } from "../controllers/placeController.js";
import { noStore } from "../middleware/noStore.js";
import { requireAuth } from "../middleware/requireAuth.js";

export const placeRouter = Router();
placeRouter.use(noStore, requireAuth);
placeRouter.get("/", getPlaces);
placeRouter.put("/:stopId", putPlace);
placeRouter.delete("/:stopId", deletePlace);
