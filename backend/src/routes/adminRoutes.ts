import { Router } from "express";
import { getChanges } from "../controllers/adminChangeController.js";
import { getSuggestionsForReview, postReview } from "../controllers/adminController.js";
import { getRouteForAdmin, getRoutesForAdmin, postRoute, putRoute } from "../controllers/adminRouteController.js";
import { getStopForAdmin, getStopsForAdmin, postStop, putStop } from "../controllers/adminStopController.js";
import { noStore } from "../middleware/noStore.js";
import { requireAdmin, requireAuth } from "../middleware/requireAuth.js";

export const adminRouter = Router();
// Protects every admin endpoint, including ones added later.
adminRouter.use(noStore, requireAuth, requireAdmin);
adminRouter.get("/suggestions", getSuggestionsForReview);
adminRouter.post("/suggestions/:id/review", postReview);
adminRouter.get("/stops", getStopsForAdmin);
adminRouter.post("/stops", postStop);
adminRouter.get("/stops/:id", getStopForAdmin);
adminRouter.put("/stops/:id", putStop);
adminRouter.get("/routes", getRoutesForAdmin);
adminRouter.post("/routes", postRoute);
adminRouter.get("/routes/:id", getRouteForAdmin);
adminRouter.put("/routes/:id", putRoute);
adminRouter.get("/changes", getChanges);
