import { Router } from "express";
import { getRouteById, getRoutes } from "../controllers/routeController.js";

/** Bus routes (the transport kind, not Express routes). */
export const routeRouter = Router();
routeRouter.get("/", getRoutes);
routeRouter.get("/:id", getRouteById);
