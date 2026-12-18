import { Router } from "express";
import { getStops } from "../controllers/stopController.js";

export const stopRouter = Router();
stopRouter.get("/", getStops);
