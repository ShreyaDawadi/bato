"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { ApiError, findJourneys, type JourneySearchResult, type VerificationStatus } from "@/lib/api";
import { JourneyCard } from "./JourneyCard";
import { JourneySearch } from "./JourneySearch";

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

/** Warns about the least trusted record in the results. */
function TrustNotice({ result }: { result: JourneySearchResult }) {
  const statuses = new Set<VerificationStatus>(
    result.journeys.flatMap((journey) =>
      journey.legs.flatMap((leg) => [leg.verificationStatus, ...leg.stops.map((stop) => stop.verificationStatus)]),
    ),
  );
  if (statuses.has("demo")) {
    return (
      <Notice kind="warning">
        <strong>Demonstration data.</strong> These stops and routes are invented. Do not use them to travel.
      </Notice>
    );
  }
  if (statuses.has("unverified") || statuses.has("community")) {
    return (
      <Notice kind="warning">
        <strong>Not fully verified.</strong> Ask the driver or conductor before you get on.
      </Notice>
    );
  }
  return null;
}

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
      .then((result) => setState({ kind: "loaded", result }))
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
          <h2 id="results-heading" className="font-heading text-xl font-semibold text-text">
            {result.from.name} to {result.to.name}
          </h2>
          <p role="status" className="text-sm text-muted">
            {count === 0 ? "No journey found" : `${count} ${count === 1 ? "journey" : "journeys"} found`}
          </p>
        </div>
        <TrustNotice result={result} />
        {count === 0 ? (
          <p className="rounded-2xl border border-border bg-surface p-6 text-text">
            Bato knows no direct bus and no journey with one change between these stops. Longer journeys are
            not supported yet. A nearby stop may work.
          </p>
        ) : (
          <>
            <ul className="space-y-4">
              {result.journeys.map((journey) => (
                <li key={journey.legs.map((leg) => leg.routeId).join("-")}>
                  <JourneyCard journey={journey} />
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted">Travel times and fares are not available yet.</p>
          </>
        )}
      </section>
    </div>
  );
}
