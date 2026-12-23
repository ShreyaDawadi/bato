import { Router } from "express";
import { postQuestion } from "../controllers/askController.js";
import { noStore } from "../middleware/noStore.js";

export const askRouter = Router();
askRouter.post("/", noStore, postQuestion);
