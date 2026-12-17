import type { Request, Response } from "express";
import { getSystemHealth } from "../services/healthService.js";

/** GET /api/v1/health — 200 when the database works, 503 when it does not. */
export async function getHealth(_req: Request, res: Response): Promise<void> {
  const health = await getSystemHealth();
  res.status(health.status === "down" ? 503 : 200).json(health);
}
