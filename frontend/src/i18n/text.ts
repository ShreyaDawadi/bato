import { en, type Text } from "./en";
import { ne } from "./ne";
import type { Language } from "./config";

export type { Text };

/** The words of the website in each language. */
export const TEXT: Record<Language, Text> = { en, ne };

/** What a person reading this language calls a stop: in Nepali the Nepali name, when there is one. */
export const stopNameIn = (language: Language, stop: { name: string; nameNe?: string | null }) =>
  language === "ne" && stop.nameNe ? stop.nameNe : stop.name;

/** The same for a vehicle type. */
export const vehicleNameIn = (language: Language, vehicle: { nameEn: string; nameNe: string }) =>
  language === "ne" && vehicle.nameNe ? vehicle.nameNe : vehicle.nameEn;
