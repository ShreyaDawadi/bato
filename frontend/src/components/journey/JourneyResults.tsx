"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { TrustNotice } from "@/components/ui/TrustNotice";
import { savedText } from "@/components/layout/Offline";
import { useNames, useText } from "@/i18n/navigation";
import { Link } from "@/i18n/navigation";
import { ApiError, findJourneys, MAX_WALK_METERS, type JourneySearchResult } from "@/lib/api";
import { useMaxWalk } from "@/lib/walkPreference";
import { JourneyCard } from "./JourneyCard";
import { JourneySearch } from "./JourneySearch";
import { addRecentSearch } from "./recentSearchStore";
import { SaveJourney } from "./SaveJourney";
import { explain, walkingMeters } from "./why";

type State =
  | { kind: "loading" }
  | { kind: "loaded"; result: JourneySearchResult }
  | { kind: "error"; message: "stopGone" | "sameStop" | "rateLimited" | "failed"; canRetry: boolean };

export function ResultsLoading() {
  const { results } = useText();
  return (
    <div className="space-y-4">
      <p role="status" className="text-muted">
        {results.loading}
      </p>
      <div aria-hidden className="h-48 animate-pulse rounded-2xl bg-border/60" />
      <div aria-hidden className="h-64 animate-pulse rounded-2xl bg-border/60" />
    </div>
  );
}

function toErrorState(error: unknown): State {
  const code = error instanceof ApiError ? error.code : "";
  if (code === "STOP_NOT_FOUND" || code === "VALIDATION_ERROR") {
    return { kind: "error", message: "stopGone", canRetry: false };
  }
  if (code === "SAME_STOP") {
    return { kind: "error", message: "sameStop", canRetry: false };
  }
  if (code === "RATE_LIMITED") {
    return { kind: "error", message: "rateLimited", canRetry: true };
  }
  return { kind: "error", message: "failed", canRetry: true };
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
  const maxWalk = useMaxWalk();
  if (!from || !to) return <JourneySearch />;
  return <Results key={`${from}-${to}-${maxWalk}`} from={from} to={to} maxWalk={maxWalk} />;
}

function Results({ from, to, maxWalk }: { from: string; to: string; maxWalk: number }) {
  const text = useText();
  const names = useNames();
  const [state, setState] = useState<State>({ kind: "loading" });
  // Changing this number runs the effect again, i.e. repeats the search.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    findJourneys(from, to, maxWalk, controller.signal)
      .then((result) => {
        setState({ kind: "loaded", result });
        addRecentSearch(result.from, result.to);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState(toErrorState(error));
      });
    return () => controller.abort();
  }, [from, to, maxWalk, attempt]);

  if (state.kind === "loading") return <ResultsLoading />;

  if (state.kind === "error") {
    return (
      <div className="space-y-6">
        <Notice kind="error">{text.results[state.message]}</Notice>
        {state.canRetry ? (
          <Button
            onClick={() => {
              setState({ kind: "loading" });
              setAttempt(attempt + 1);
            }}
          >
            {text.common.tryAgain}
          </Button>
        ) : (
          <JourneySearch />
        )}
      </div>
    );
  }

  const { result } = state;
  const count = result.journeys.length;
  const reasons = explain(result.journeys);
  return (
    <div className="space-y-6">
      <JourneySearch initialFrom={result.from} initialTo={result.to} />
      <section aria-labelledby="results-heading" className="space-y-4">
        <div>
          <h2 id="results-heading" className="section-title">
            {text.between(names.stop(result.from), names.stop(result.to))}
          </h2>
          <p role="status" className="text-sm text-muted">
            {text.results.found(count)}
          </p>
          {count > 1 && <p className="text-sm text-muted">{text.why.order}</p>}
        </div>
        {result.savedAt && <Notice kind="warning">{savedText(text, result.savedAt)}</Notice>}
        {maxWalk < MAX_WALK_METERS && (
          <p className="text-sm text-muted">
            {maxWalk === 0 ? text.results.noWalkNote : text.results.walkNote(text.distance(maxWalk))}{" "}
            <Link href="/account" className="link">
              {text.results.changeWalk}
            </Link>
          </p>
        )}
        <SaveJourney from={result.from.id} to={result.to.id} />
        <TrustNotice statuses={statusesIn(result)} />
        {count === 0 ? (
          <p className="rounded-2xl border border-border bg-surface p-6 text-text">
            {text.results.none}
          </p>
        ) : (
          <>
            <ul className="space-y-4">
              {result.journeys.map((journey, index) => (
                <li key={journey.legs.map((leg) => leg.routeId).join("-")}>
                  <JourneyCard journey={journey} from={result.from} to={result.to} why={reasons[index]!} />
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted">
              {text.results.noTimes}
              {result.journeys.some((journey) => walkingMeters(journey) > 0) &&
                text.results.footpaths}
            </p>
          </>
        )}
      </section>
    </div>
  );
}
