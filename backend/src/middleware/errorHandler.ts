/**
 * Central error handler.
 *
 * Express calls this when any route throws (Express 5 also catches errors
 * from async handlers automatically). Every error leaves the API in the
 * same JSON shape: { error: { code, message, details? } }.
 * Unexpected errors never leak stack traces or SQL to the client.
 */
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { HttpError } from "../utils/httpError.js";
import { env } from "../config/env.js";

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      error: { code: "VALIDATION_ERROR", message: "Invalid request", details: err.issues },
    });
    return;
  }
  // Body-parser errors (malformed JSON, body too large) carry a status.
  const status = (err as { status?: number }).status;
  if (status === 400 || status === 413) {
    res.status(status).json({
      error: {
        code: status === 413 ? "PAYLOAD_TOO_LARGE" : "BAD_REQUEST",
        message: status === 413 ? "Request body is too large" : "Malformed request body",
      },
    });
    return;
  }
  if (env.NODE_ENV !== "test") console.error("[error]", err);
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Something went wrong" } });
}
