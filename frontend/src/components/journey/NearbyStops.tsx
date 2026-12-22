"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { StopName } from "@/components/ui/StopName";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { findNearbyStops, type NearbyStop, type Stop } from "@/lib/api";
import { useText } from "@/i18n/navigation";
import type { Text } from "@/i18n/text";

type State =
  | { kind: "idle" | "searching" }
  | { kind: "failed"; message: string }
  | { kind: "found"; stops: NearbyStop[]; rough: boolean };

const getPosition = () =>
  new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000,
    }),
  );

/** 1 = refused by the person or the browser, the other codes = the device could not tell. */
const reason = ({ nearby }: Text, error: unknown) =>
  typeof GeolocationPositionError === "undefined" || !(error instanceof GeolocationPositionError)
    ? nearby.failed
    : error.code === 1
      ? nearby.denied
      : nearby.unknown;

/** Asks for the location only after the button is pressed. Nothing is stored. */
export function NearbyStops({ onChoose }: { onChoose: (stop: Stop) => void }) {
  const text = useText();
  const { nearby } = text;
  const [state, setState] = useState<State>({ kind: "idle" });
  const request = useRef<AbortController>(undefined);
  useEffect(() => () => request.current?.abort(), []);

  async function search() {
    if (state.kind === "searching") return;
    const controller = new AbortController();
    request.current = controller;
    setState({ kind: "searching" });
    try {
      const { coords } = await getPosition();
      if (controller.signal.aborted) return;
      const stops = await findNearbyStops(coords, controller.signal);
      setState({ kind: "found", stops, rough: coords.accuracy > 500 });
    } catch (error) {
      if (!controller.signal.aborted) setState({ kind: "failed", message: reason(text, error) });
    }
  }

  return (
    <div className="space-y-3">
      <Button variant="quiet" onClick={search} className="w-full sm:w-auto">
        {state.kind === "searching" ? nearby.searching : nearby.button}
      </Button>
      <p role="status" className="sr-only">
        {state.kind === "searching" && nearby.searchingStatus}
        {state.kind === "found" && nearby.found(state.stops.length)}
      </p>
      {state.kind === "failed" && <Notice kind="error">{state.message}</Notice>}
      {state.kind === "found" && state.stops.length === 0 && (
        <p className="text-sm text-muted">{nearby.none}</p>
      )}
      {state.kind === "found" && state.stops.length > 0 && (
        <section aria-label={nearby.label}>
          <p className="text-sm text-muted">
            {nearby.choose}
            {state.rough && nearby.rough}
          </p>
          <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
            {state.stops.map((stop) => (
              <li key={stop.id}>
                <button
                  type="button"
                  onClick={() => {
                    setState({ kind: "idle" });
                    onChoose(stop);
                  }}
                  className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-lilac"
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-text">
                      <StopName stop={stop} />
                    </span>
                    <span className="block text-sm text-muted">
                      {[nearby.away(text.distance(stop.distanceMeters)), stop.landmark].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <VerificationBadge status={stop.verificationStatus} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
