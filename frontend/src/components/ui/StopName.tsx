"use client";

import { useLanguage } from "@/i18n/navigation";
import type { Stop } from "@/lib/api";

/**
 * A stop's name, with the name in the other language after it when there is one:
 * on English pages the English name first, on Nepali pages the Nepali one.
 */
export function StopName({ stop }: { stop: Pick<Stop, "name" | "nameNe" | "verificationStatus"> }) {
  const language = useLanguage();
  if (language === "ne" && stop.nameNe) {
    return (
      <>
        {stop.nameNe}
        <span lang="en" className="ml-2 text-sm font-normal text-muted">
          {stop.name}
        </span>
      </>
    );
  }
  return (
    <>
      {stop.name}
      {stop.nameNe && (
        <span lang="ne" className="ml-2 font-nepali text-sm font-normal text-muted">
          {stop.nameNe}
        </span>
      )}
    </>
  );
}
