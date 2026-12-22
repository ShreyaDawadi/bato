import type { Request, Response } from "express";
import { z } from "zod";
import { changer } from "../middleware/requireAuth.js";
import { createRoute, findRouteForAdmin, listRoutesForAdmin, updateRoute } from "../services/adminRouteService.js";
import { HttpError } from "../utils/httpError.js";
import { idSchema, lineSchema, optionalLineSchema, searchTextSchema } from "../utils/validation.js";

const paramsSchema = z.object({ id: idSchema });

const listSchema = z.object({
  q: searchTextSchema.optional(),
  status: z.enum(["demo", "unverified", "community", "verified"]).optional(),
  active: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});

// Every field is required, so a forgotten one is an error and never erases data.
const fields = {
  routeName: lineSchema(2, 160),
  routeCode: optionalLineSchema(20),
  vehicleType: z.string().regex(/^[a-z_]{1,30}$/),
  directionLabel: lineSchema(2, 160),
  reverseRouteId: idSchema.nullable(),
  // A circular route repeats a stop, but never twice in a row.
  stopIds: z
    .array(idSchema)
    .max(200)
    .refine((ids) => ids.every((id, index) => id !== ids[index - 1]), "The same stop is listed twice in a row"),
  isActive: z.boolean(),
  // "demo" is missing on purpose: only the seed file makes demo data.
  verificationStatus: z.enum(["unverified", "community", "verified"]),
  allowDuplicate: z.boolean().default(false),
};
// A hidden route may be unfinished.
const enoughStops = (route: { isActive: boolean; stopIds: string[] }) => !route.isActive || route.stopIds.length >= 2;
const stopsNeeded = { path: ["stopIds"], error: "A public route needs at least two stops" };

const routeSchema = z.strictObject(fields).refine(enoughStops, stopsNeeded);
const changeSchema = z.strictObject({ ...fields, updatedAt: z.iso.datetime() }).refine(enoughStops, stopsNeeded);

/** GET /api/v1/admin/routes?q=&status=&active=&limit=&offset= */
export async function getRoutesForAdmin(req: Request, res: Response): Promise<void> {
  const { limit, offset, ...filter } = listSchema.parse(req.query);
  const { total, routes } = await listRoutesForAdmin(filter, limit, offset);
  res.json({ total, limit, offset, routes });
}

/** GET /api/v1/admin/routes/:id */
export async function getRouteForAdmin(req: Request, res: Response): Promise<void> {
  const route = await findRouteForAdmin(paramsSchema.parse(req.params).id);
  if (!route) throw new HttpError(404, "ROUTE_NOT_FOUND", "Route not found");
  res.json({ route });
}

/** POST /api/v1/admin/routes */
export async function postRoute(req: Request, res: Response): Promise<void> {
  const { allowDuplicate, ...input } = routeSchema.parse(req.body);
  res.status(201).json({ route: await createRoute(input, allowDuplicate, changer(res)) });
}

/** PUT /api/v1/admin/routes/:id */
export async function putRoute(req: Request, res: Response): Promise<void> {
  const { id } = paramsSchema.parse(req.params);
  const { allowDuplicate, updatedAt, ...input } = changeSchema.parse(req.body);
  res.json({ route: await updateRoute(id, input, new Date(updatedAt), allowDuplicate, changer(res)) });
}
