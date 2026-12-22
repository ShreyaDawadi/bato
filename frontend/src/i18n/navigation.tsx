"use client";

/**
 * Next.js navigation that keeps the language of the page: on a Nepali page,
 * <Link href="/routes"> leads to /ne/routes. Use these instead of next/link and
 * next/navigation wherever an address is written.
 */
import NextLink from "next/link";
import { usePathname as useNextPathname, useRouter as useNextRouter } from "next/navigation";
import { createContext, useContext, useMemo, type ComponentProps, type ReactNode } from "react";
import { DEFAULT_LANGUAGE, localPath, withoutLanguage, type Language } from "./config";

const LanguageContext = createContext<Language>(DEFAULT_LANGUAGE);

export function LanguageProvider({ language, children }: { language: Language; children: ReactNode }) {
  return <LanguageContext value={language}>{children}</LanguageContext>;
}

export const useLanguage = () => useContext(LanguageContext);

/** Turns a path of this site into the address in the current language. */
export function useLocalPath(): (path: string) => string {
  const language = useLanguage();
  return (path) => localPath(language, path);
}

export function Link({ href, ...props }: ComponentProps<typeof NextLink> & { href: string }) {
  return <NextLink href={useLocalPath()(href)} {...props} />;
}

export function useRouter() {
  const router = useNextRouter();
  const local = useLocalPath();
  return useMemo(
    () => ({
      ...router,
      push: (path: string, options?: Parameters<typeof router.push>[1]) => router.push(local(path), options),
      replace: (path: string, options?: Parameters<typeof router.replace>[1]) => router.replace(local(path), options),
    }),
    [router, local],
  );
}

/** The current path without the language, e.g. "/routes" on /ne/routes. */
export const usePathname = () => withoutLanguage(useNextPathname());
