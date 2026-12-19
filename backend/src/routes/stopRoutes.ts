import { Router } from "express";
import { getStops, postNearbyStops } from "../controllers/stopController.js";
import { noStore } from "../middleware/noStore.js";

export const stopRouter = Router();
stopRouter.get("/", getStops);
stopRouter.post("/nearby", noStore, postNearbyStops);
