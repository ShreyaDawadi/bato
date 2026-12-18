import Link from "next/link";
import type { Stop } from "@/lib/api";

type StopName = Pick<Stop, "id" | "name">;

export const journeyPath = (from: string, to: string) => `/journeys?${new URLSearchParams({ from, to })}`;

/** Runs a search again. */
export function JourneyLink({ from, to }: { from: StopName; to: StopName }) {
  return (
    <Link
      href={journeyPath(from.id, to.id)}
      className="flex min-h-12 items-center rounded-xl border border-border bg-surface px-4 py-2 font-medium break-words text-text shadow-sm hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
    >
      {from.name} to {to.name}
    </Link>
  );
}
