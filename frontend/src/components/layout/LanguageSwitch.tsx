"use client";

import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { localPath } from "@/i18n/config";
import { useLanguage, usePathname } from "@/i18n/navigation";

/** The same page in the other language. Each name is written in its own language. */
const OTHER = {
  en: { language: "ne", name: "नेपाली", label: "यो पृष्ठ नेपालीमा" },
  ne: { language: "en", name: "English", label: "This page in English" },
} as const;

function SwitchLink({ path }: { path: string }) {
  const other = OTHER[useLanguage()];
  return (
    <NextLink
      href={localPath(other.language, path)}
      hrefLang={other.language}
      lang={other.language}
      aria-label={other.label}
      className="inline-flex min-h-11 items-center rounded px-3 font-semibold text-primary underline hover:decoration-2"
    >
      {other.name}
    </NextLink>
  );
}

/** The address is only known in the browser for pages like /routes/[id] and with ?from=…. */
function CurrentPage() {
  const query = useSearchParams().toString();
  return <SwitchLink path={usePathname() + (query ? `?${query}` : "")} />;
}

export function LanguageSwitch() {
  return (
    <div>
      <Suspense fallback={<SwitchLink path="/" />}>
        <CurrentPage />
      </Suspense>
    </div>
  );
}
