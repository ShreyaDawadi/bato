/**
 * All versioned API routes live under /api/v1.
 * Each feature (stops, routes, journeys, ...) adds its own router here.
 */
import { Router } from "express";
import { authRouter } from "./authRoutes.js";
import { healthRouter } from "./healthRoutes.js";
import { journeyRouter } from "./journeyRoutes.js";
import { routeRouter } from "./routeRoutes.js";
import { stopRouter } from "./stopRoutes.js";
import { suggestionRouter } from "./suggestionRoutes.js";

export const apiRouter = Router();
apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/stops", stopRouter);
apiRouter.use("/routes", routeRouter);
apiRouter.use("/journeys", journeyRouter);
apiRouter.use("/suggestions", suggestionRouter);
