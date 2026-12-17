/**
 * All versioned API routes live under /api/v1.
 * Each feature (stops, routes, journeys, ...) adds its own router here.
 */
import { Router } from "express";
import { healthRouter } from "./healthRoutes.js";

export const apiRouter = Router();
apiRouter.use("/health", healthRouter);
