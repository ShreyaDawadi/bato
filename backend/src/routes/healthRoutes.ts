import { Router } from "express";
import { getHealth } from "../controllers/healthController.js";

export const healthRouter = Router();
healthRouter.get("/", getHealth);
// For the host, which asks every few seconds. No query: that would keep a database
// that sleeps when unused, and is paid by the hour, awake all day.
healthRouter.get("/live", (_req, res) => {
  res.json({ status: "ok" });
});
