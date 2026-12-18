import type { NextFunction, Request, Response } from "express";

/** For answers about one person: they must never be stored by a cache. */
export function noStore(_req: Request, res: Response, next: NextFunction): void {
  res.set("Cache-Control", "no-store");
  next();
}
