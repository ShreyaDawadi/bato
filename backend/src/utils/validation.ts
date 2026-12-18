/** Zod rules shared by several endpoints. */
import { z } from "zod";

/** Ids stay text, because a BIGINT can be too large for a JavaScript number. */
export const idSchema = z.string().regex(/^[1-9]\d{0,17}$/, "Must be a valid id");

/** Text over several lines: line breaks and tabs are fine, other control characters are not. */
export const longTextSchema = z
  .string()
  .trim()
  .regex(/^(?:\P{Cc}|[\n\r\t])*$/u, "Must not contain control characters");

export const searchTextSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  // PostgreSQL text cannot contain a NUL character.
  .refine((value) => !value.includes("\0"), "Invalid character");
