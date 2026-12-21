"use client";

import { useState } from "react";
import { StopMap, type MapLine } from "@/components/map/StopMap";
import { Button } from "@/components/ui/Button";
import type { Journey, JourneyStop } from "@/lib/api";

/** The rides, and the walks before, between and after them. */
function toLines({ legs, walkToEndMeters }: Journey, from: JourneyStop, to: JourneyStop): MapLine[] {
  const lines: MapLine[] = [];
  let here = from;
  for (const { walkMeters, stops } of legs) {
    if (walkMeters > 0) lines.push({ kind: "walk", stops: [here, stops[0]!] });
    lines.push({ kind: "ride", stops });
    here = stops.at(-1)!;
  }
  if (walkToEndMeters > 0) lines.push({ kind: "walk", stops: [here, to] });
  return lines;
}

/** Closed at first: a page can have several journeys, and map pictures cost mobile data. */
export function JourneyMap({ journey, from, to }: { journey: Journey; from: JourneyStop; to: JourneyStop }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-4 space-y-4">
      <Button variant="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide map" : "Show on a map"}
      </Button>
      {open && <StopMap label={`Map from ${from.name} to ${to.name}`} lines={toLines(journey, from, to)} />}
    </div>
  );
}
