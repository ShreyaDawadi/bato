import { Router } from "express";
import { getJourneys } from "../controllers/journeyController.js";

export const journeyRouter = Router();
journeyRouter.get("/", getJourneys);
