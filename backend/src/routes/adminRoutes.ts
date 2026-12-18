import { Router } from "express";
import { getSuggestionsForReview, postReview } from "../controllers/adminController.js";
import { noStore } from "../middleware/noStore.js";
import { requireAdmin, requireAuth } from "../middleware/requireAuth.js";

export const adminRouter = Router();
// Protects every admin endpoint, including ones added later.
adminRouter.use(noStore, requireAuth, requireAdmin);
adminRouter.get("/suggestions", getSuggestionsForReview);
adminRouter.post("/suggestions/:id/review", postReview);
