"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { TrustNotice } from "@/components/ui/TrustNotice";
import { savedText } from "@/components/layout/Offline";
import { ApiError, findJourneys, type JourneySearchResult } from "@/lib/api";
import { JourneyCard } from "./JourneyCard";
import { JourneySearch } from "./JourneySearch";
import { addRecentSearch } from "./recentSearchStore";
import { SaveJourney } from "./SaveJourney";

type State =
  | { kind: "loading" }
  | { kind: "loaded"; result: JourneySearchResult }
  | { kind: "error"; message: string; canRetry: boolean };

export function ResultsLoading() {
  return (
    <div className="space-y-4">
      <p role="status" className="text-muted">
        Looking for journeys…
      </p>
      <div aria-hidden className="h-48 animate-pulse rounded-2xl bg-border/60" />
      <div aria-hidden className="h-64 animate-pulse rounded-2xl bg-border/60" />
    </div>
  );
}

function toErrorState(error: unknown): State {
  const code = error instanceof ApiError ? error.code : "";
  if (code === "STOP_NOT_FOUND" || code === "VALIDATION_ERROR") {
    return { kind: "error", message: "One of these stops does not exist any more. Please choose again.", canRetry: false };
  }
  if (code === "SAME_STOP") {
    return { kind: "error", message: "Start and destination are the same stop. Please choose again.", canRetry: false };
  }
  if (code === "RATE_LIMITED") {
    return { kind: "error", message: "Too many searches in a short time. Please wait a minute.", canRetry: true };
  }
  return { kind: "error", message: "Journeys could not be loaded. Please try again.", canRetry: true };
}

const statusesIn = (result: JourneySearchResult) =>
  result.journeys.flatMap((journey) =>
    journey.legs.flatMap((leg) => [leg.verificationStatus, ...leg.stops.map((stop) => stop.verificationStatus)]),
  );

/** Reads the two stops from the URL. The key starts a fresh search when they change. */
export function JourneyResults() {
  const params = useSearchParams();
  const from = params.get("from");
  const to = params.get("to");
  if (!from || !to) return <JourneySearch />;
  return <Results key={`${from}-${to}`} from={from} to={to} />;
}

function Results({ from, to }: { from: string; to: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  // Changing this number runs the effect again, i.e. repeats the search.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    findJourneys(from, to, controller.signal)
      .then((result) => {
        setState({ kind: "loaded", result });
        addRecentSearch(result.from, result.to);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState(toErrorState(error));
      });
    return () => controller.abort();
  }, [from, to, attempt]);

  if (state.kind === "loading") return <ResultsLoading />;

  if (state.kind === "error") {
    return (
      <div className="space-y-6">
        <Notice kind="error">{state.message}</Notice>
        {state.canRetry ? (
          <Button
            onClick={() => {
              setState({ kind: "loading" });
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </Button>
        ) : (
          <JourneySearch />
        )}
      </div>
    );
  }

  const { result } = state;
  const count = result.journeys.length;
  return (
    <div className="space-y-6">
      <JourneySearch initialFrom={result.from} initialTo={result.to} />
      <section aria-labelledby="results-heading" className="space-y-4">
        <div>
          <h2 id="results-heading" className="section-title">
            {result.from.name} to {result.to.name}
          </h2>
          <p role="status" className="text-sm text-muted">
            {count === 0 ? "No journey found" : `${count} ${count === 1 ? "journey" : "journeys"} found`}
          </p>
        </div>
        {result.savedAt && <Notice kind="warning">{savedText(result.savedAt)}</Notice>}
        <SaveJourney from={result.from.id} to={result.to.id} />
        <TrustNotice statuses={statusesIn(result)} />
        {count === 0 ? (
          <p className="rounded-2xl border border-border bg-surface p-6 text-text">
            Bato knows no journey between these stops with at most three changes of bus, even with a short walk.
          </p>
        ) : (
          <>
            <ul className="space-y-4">
              {result.journeys.map((journey) => (
                <li key={journey.legs.map((leg) => leg.routeId).join("-")}>
                  <JourneyCard journey={journey} from={result.from} to={result.to} />
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted">
              Travel times and fares are not available yet.
              {result.journeys.some((journey) => journey.walkToEndMeters + journey.legs.reduce((sum, leg) => sum + leg.walkMeters, 0) > 0) &&
                " Bato does not know the footpaths, so a walk can be longer than shown."}
            </p>
          </>
        )}
      </section>
    </div>
  );
}
