/**
 * Bato's languages. English pages keep the plain addresses (/routes); Nepali
 * pages start with /ne (/ne/routes). proxy.ts sends the plain addresses to the
 * English pages in app/[lang]/.
 */
export const LANGUAGES = ["en", "ne"] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = "en";

export const isLanguage = (value: string): value is Language => (LANGUAGES as readonly string[]).includes(value);

/** "/routes" in the given language: "/routes" or "/ne/routes". Only for paths on this site. */
export function localPath(language: Language, path: string): string {
  if (language === DEFAULT_LANGUAGE || !path.startsWith("/") || path.startsWith("//")) return path;
  return path === "/" ? "/ne" : `/ne${path}`;
}

/** The other way round: "/ne/routes" and "/en/routes" are both "/routes". */
export function withoutLanguage(path: string): string {
  const match = /^\/(en|ne)(?=\/|$)/.exec(path);
  if (!match) return path;
  return path.slice(match[0].length) || "/";
}
