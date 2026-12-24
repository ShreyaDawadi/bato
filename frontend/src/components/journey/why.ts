/**
 * Why a journey is where it is in the list, from the facts on the page only.
 *
 * The search sorts by changes, then by stops and walking (journeyService.ts). The
 * first journey says in what it is the best; the others say how they differ from it.
 */
import type { Journey } from "@/lib/api";

/** Distances are straight lines, so a smaller difference means nothing. */
const SAME_WALK_METERS = 50;

export type Why =
  | { kind: "first"; best: ("changes" | "stops" | "walking")[] }
  /** Positive = more than the first journey; 0 = the same. */
  | { kind: "other"; changes: number; stops: number; walking: number };

export const walkingMeters = ({ legs, walkToEndMeters }: Journey) =>
  legs.reduce((sum, leg) => sum + leg.walkMeters, walkToEndMeters);

function difference(journey: Journey, first: Journey) {
  const walking = walkingMeters(journey) - walkingMeters(first);
  return {
    changes: journey.transfers - first.transfers,
    stops: journey.stopCount - first.stopCount,
    walking: Math.abs(walking) < SAME_WALK_METERS ? 0 : walking,
  };
}

/** One entry for each journey; null when there is nothing to say. */
export function explain(journeys: Journey[]): (Why | null)[] {
  const [first, ...others] = journeys;
  // Going on foot cannot be compared with a bus by counting stops.
  if (!first || first.legs.length === 0) return journeys.map(() => null);
  const differences = others.map((journey) => difference(journey, first));
  const best = (["changes", "stops", "walking"] as const).filter(
    (fact) => differences.every((other) => other[fact] >= 0) && differences.some((other) => other[fact] > 0),
  );
  return [
    best.length > 0 ? { kind: "first", best } : null,
    ...differences.map((other): Why | null =>
      other.changes || other.stops || other.walking ? { kind: "other", ...other } : null,
    ),
  ];
}
