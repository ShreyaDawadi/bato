"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { StopName } from "@/components/ui/StopName";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { findNearbyStops, type NearbyStop, type Stop } from "@/lib/api";

type State =
  | { kind: "idle" | "searching" }
  | { kind: "failed"; message: string }
  | { kind: "found"; stops: NearbyStop[]; rough: boolean };

const distance = (meters: number) =>
  meters < 1000 ? `${Math.max(10, Math.round(meters / 10) * 10)} m` : `${(meters / 1000).toFixed(1)} km`;

const getPosition = () =>
  new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000,
    }),
  );

/** 1 = refused by the person or the browser, the other codes = the device could not tell. */
const reason = (error: unknown) =>
  typeof GeolocationPositionError === "undefined" || !(error instanceof GeolocationPositionError)
    ? "The stops near you could not be loaded. Please try again."
    : error.code === 1
      ? "Bato may not use your location. Allow it in your browser's settings, or type a stop name."
      : "Your location could not be found. Please try again, or type a stop name.";

/** Asks for the location only after the button is pressed. Nothing is stored. */
export function NearbyStops({ onChoose }: { onChoose: (stop: Stop) => void }) {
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
      if (!controller.signal.aborted) setState({ kind: "failed", message: reason(error) });
    }
  }

  return (
    <div className="space-y-3">
      <Button variant="quiet" onClick={search} className="w-full sm:w-auto">
        {state.kind === "searching" ? "Finding stops…" : "Find stops near me"}
      </Button>
      <p role="status" className="sr-only">
        {state.kind === "searching" && "Finding stops near you"}
        {state.kind === "found" && `${state.stops.length} ${state.stops.length === 1 ? "stop" : "stops"} found near you`}
      </p>
      {state.kind === "failed" && <Notice kind="error">{state.message}</Notice>}
      {state.kind === "found" && state.stops.length === 0 && (
        <p className="text-sm text-muted">No stop with a known bus within 3 km of you.</p>
      )}
      {state.kind === "found" && state.stops.length > 0 && (
        <section aria-label="Stops near you">
          <p className="text-sm text-muted">
            Choose where to start. Distances are in a straight line.
            {state.rough && " Your location is only approximate."}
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
                  className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-mint"
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-text">
                      <StopName stop={stop} />
                    </span>
                    <span className="block text-sm text-muted">
                      {[`${distance(stop.distanceMeters)} away`, stop.landmark].filter(Boolean).join(" · ")}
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
