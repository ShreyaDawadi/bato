"use client";

import { Link, useNames, useText } from "@/i18n/navigation";
import type { Stop } from "@/lib/api";

type StopName = Pick<Stop, "id" | "name"> & { nameNe?: string | null };

export const journeyPath = (from: string, to: string) => `/journeys?${new URLSearchParams({ from, to })}`;

/** Runs a search again. */
export function JourneyLink({ from, to }: { from: StopName; to: StopName }) {
  const text = useText();
  const names = useNames();
  return (
    <Link
      href={journeyPath(from.id, to.id)}
      className="flex min-h-12 items-center rounded-xl border border-border bg-surface px-4 py-2 font-medium break-words text-text shadow-sm hover:border-primary"
    >
      {text.between(names.stop(from), names.stop(to))}
    </Link>
  );
}
