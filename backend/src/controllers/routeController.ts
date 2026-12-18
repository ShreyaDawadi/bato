import type { Request, Response } from "express";
import { z } from "zod";
import { getRoute, listRoutes } from "../services/routeService.js";
import { HttpError } from "../utils/httpError.js";
import { idSchema, searchTextSchema } from "../utils/validation.js";

const listSchema = z.object({
  q: searchTextSchema.optional(),
  vehicleType: z.string().regex(/^[a-z_]{1,30}$/).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});

/** GET /api/v1/routes?q=&vehicleType=&limit=&offset= */
export async function getRoutes(req: Request, res: Response): Promise<void> {
  const filter = listSchema.parse(req.query);
  const { total, routes } = await listRoutes(filter);
  res.json({ total, limit: filter.limit, offset: filter.offset, routes });
}

/** GET /api/v1/routes/:id */
export async function getRouteById(req: Request, res: Response): Promise<void> {
  const { id } = z.object({ id: idSchema }).parse(req.params);
  const route = await getRoute(id);
  if (!route) throw new HttpError(404, "ROUTE_NOT_FOUND", "Route not found");
  res.json({ route });
}
