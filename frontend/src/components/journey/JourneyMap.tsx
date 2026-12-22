"use client";

import { useState } from "react";
import { StopMap, type MapLine } from "@/components/map/StopMap";
import { Button } from "@/components/ui/Button";
import { useNames, useText } from "@/i18n/navigation";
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
  const { map } = useText();
  const names = useNames();
  return (
    <div className="mt-4 space-y-4">
      <Button variant="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? map.hide : map.show}
      </Button>
      {open && <StopMap label={map.journey(names.stop(from), names.stop(to))} lines={toLines(journey, from, to)} />}
    </div>
  );
}
