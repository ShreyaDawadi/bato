"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/components/account/SessionProvider";
import { Link, useNames, useText } from "@/i18n/navigation";
import { fetchPlaces, type Place, type Stop } from "@/lib/api";
import { placeName } from "./placeName";

type Props = {
  /** Which field a tap fills: the start until it has a stop, then the destination. */
  next: "from" | "to";
  onChoose: (stop: Stop, field: "from" | "to") => void;
};

/** One tap puts a saved place into the journey search. Nothing for guests or without places. */
export function PlaceButtons(props: Props) {
  const { user } = useSession();
  return user ? <Buttons key={user.id} {...props} /> : null;
}

function Buttons({ next, onChoose }: Props) {
  const text = useText();
  const words = text.places;
  const names = useNames();
  const [places, setPlaces] = useState<Place[]>([]);
  const [chosen, setChosen] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    fetchPlaces(controller.signal)
      .then((found) => setPlaces(found.filter((place) => place.isAvailable)))
      .catch(() => {}); // the search works without them
    return () => controller.abort();
  }, []);

  if (places.length === 0) return null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p id="your-places" className="text-sm font-semibold text-text">
          {words.quick}
        </p>
        <Link href="/account" className="inline-flex min-h-11 items-center text-sm link">
          {words.manage}
        </Link>
      </div>
      <ul aria-labelledby="your-places" className="flex flex-wrap gap-2">
        {places.map((place) => {
          const name = placeName(text, place);
          return (
            <li key={place.stop.id}>
              <button
                type="button"
                onClick={() => {
                  onChoose(place.stop, next);
                  setChosen(next === "from" ? words.isStart(name) : words.isDestination(name));
                }}
                className="flex min-h-11 cursor-pointer flex-col items-start rounded-xl border border-border bg-surface px-3 py-1.5 text-left hover:border-primary hover:bg-lilac"
              >
                <span className="text-sm font-semibold text-primary">{name}</span>
                <span className="text-xs text-muted">{names.stop(place.stop)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p role="status" className="sr-only">
        {chosen}
      </p>
    </div>
  );
}
