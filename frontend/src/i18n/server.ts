import { lang } from "next/root-params";
import { DEFAULT_LANGUAGE, isLanguage, type Language } from "./config";
import { TEXT } from "./text";

/** The language of the address, for server components and metadata. */
export async function pageLanguage(): Promise<Language> {
  const language = await lang();
  return isLanguage(language) ? language : DEFAULT_LANGUAGE;
}

/** The words of the website in the language of the address. */
export async function serverText() {
  return TEXT[await pageLanguage()];
}

/** For a page that only has a title. */
export const titleFrom = (pick: (text: (typeof TEXT)["en"]) => string) => async () => ({ title: pick(await serverText()) });
