import type { Stop } from "@/lib/api";

/** A stop's name, with the Nepali name after it when there is one. */
export function StopName({ stop }: { stop: Pick<Stop, "name" | "nameNe" | "verificationStatus"> }) {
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
