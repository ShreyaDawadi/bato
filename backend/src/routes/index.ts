/**
 * All versioned API routes live under /api/v1.
 * Each feature (stops, routes, journeys, ...) adds its own router here, and
 * its description to openapi/spec.ts.
 */
import { Router } from "express";
import { env } from "../config/env.js";
import { adminRouter } from "./adminRoutes.js";
import { askRouter } from "./askRoutes.js";
import { authRouter } from "./authRoutes.js";
import { docsRouter } from "./docsRoutes.js";
import { healthRouter } from "./healthRoutes.js";
import { journeyRouter } from "./journeyRoutes.js";
import { placeRouter } from "./placeRoutes.js";
import { routeRouter } from "./routeRoutes.js";
import { savedJourneyRouter } from "./savedJourneyRoutes.js";
import { stopRouter } from "./stopRoutes.js";
import { suggestionRouter } from "./suggestionRoutes.js";

/** Exported so a test can check that every endpoint is documented. */
export const featureRouters: Record<string, Router> = {
  "/health": healthRouter,
  "/auth": authRouter,
  "/stops": stopRouter,
  "/ask": askRouter,
  "/routes": routeRouter,
  "/journeys": journeyRouter,
  "/saved-journeys": savedJourneyRouter,
  "/places": placeRouter,
  "/suggestions": suggestionRouter,
  "/admin": adminRouter,
};

export const apiRouter = Router();
for (const [path, router] of Object.entries(featureRouters)) apiRouter.use(path, router);
if (env.NODE_ENV !== "production") apiRouter.use(docsRouter);
