import type { Request, Response } from "express";
import { z } from "zod";
import { changer } from "../middleware/requireAuth.js";
import { createStop, findStopForAdmin, listStopsForAdmin, updateStop } from "../services/adminStopService.js";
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
const stopSchema = z.strictObject({
  name: lineSchema(2, 120),
  nameNe: optionalLineSchema(120),
  area: optionalLineSchema(120),
  municipality: optionalLineSchema(120),
  landmark: optionalLineSchema(120),
  // The same box around the valley as in the database. It also catches a
  // swapped latitude and longitude.
  location: z
    .strictObject({ latitude: z.number().min(27.5).max(27.9), longitude: z.number().min(85.1).max(85.6) })
    .nullable(),
  aliases: z
    .array(z.strictObject({ alias: lineSchema(1, 120), language: z.enum(["en", "ne", "ne-Latn"]) }))
    .max(20),
  isActive: z.boolean(),
  // "demo" is missing on purpose: only the seed file makes demo data.
  verificationStatus: z.enum(["unverified", "community", "verified"]),
  allowSameName: z.boolean().default(false),
});
const changeSchema = stopSchema.extend({ updatedAt: z.iso.datetime() });

/** GET /api/v1/admin/stops?q=&status=&active=&limit=&offset= */
export async function getStopsForAdmin(req: Request, res: Response): Promise<void> {
  const { limit, offset, ...filter } = listSchema.parse(req.query);
  const { total, stops } = await listStopsForAdmin(filter, limit, offset);
  res.json({ total, limit, offset, stops });
}

/** GET /api/v1/admin/stops/:id */
export async function getStopForAdmin(req: Request, res: Response): Promise<void> {
  const stop = await findStopForAdmin(paramsSchema.parse(req.params).id);
  if (!stop) throw new HttpError(404, "STOP_NOT_FOUND", "Stop not found");
  res.json({ stop });
}

/** POST /api/v1/admin/stops */
export async function postStop(req: Request, res: Response): Promise<void> {
  const { allowSameName, ...input } = stopSchema.parse(req.body);
  res.status(201).json({ stop: await createStop(input, allowSameName, changer(res)) });
}

/** PUT /api/v1/admin/stops/:id */
export async function putStop(req: Request, res: Response): Promise<void> {
  const { id } = paramsSchema.parse(req.params);
  const { allowSameName, updatedAt, ...input } = changeSchema.parse(req.body);
  res.json({ stop: await updateStop(id, input, new Date(updatedAt), allowSameName, changer(res)) });
}
