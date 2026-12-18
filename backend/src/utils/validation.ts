/** Zod rules shared by several endpoints. */
import { z } from "zod";

/** Ids stay text, because a BIGINT can be too large for a JavaScript number. */
export const idSchema = z.string().regex(/^[1-9]\d{0,17}$/, "Must be a valid id");

/** Text over several lines: line breaks and tabs are fine, other control characters are not. */
export const longTextSchema = z
  .string()
  .trim()
  .regex(/^(?:\P{Cc}|[\n\r\t])*$/u, "Must not contain control characters");

/** One line of text. Spaces and line breaks next to each other become one space. */
const singleSpaced = z.string().transform((value) => value.replace(/\s+/g, " ").trim());

/** The limits count whole characters, as PostgreSQL does. */
export const lineSchema = (min: number, max: number) =>
  singleSpaced.pipe(
    z.string().regex(new RegExp(`^\\P{Cc}{${min},${max}}$`, "u"), `Must be ${min} to ${max} plain characters`),
  );

/** Like lineSchema, but empty text means "not known" and becomes null. */
export const optionalLineSchema = (max: number) =>
  z.union([z.null(), lineSchema(0, max).transform((value) => value || null)]);

export const searchTextSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  // PostgreSQL text cannot contain a NUL character.
  .refine((value) => !value.includes("\0"), "Invalid character");
