"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SuggestionCard } from "@/components/suggestions/SuggestionCard";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { fetchSuggestionsForReview, type AdminSuggestion, type Suggestion } from "@/lib/api";
import { ReviewForm } from "./ReviewForm";

type Status = Suggestion["status"];

const filters: { status: Status; label: string; empty: string }[] = [
  { status: "pending", label: "Waiting", empty: "Nothing is waiting for review." },
  { status: "approved", label: "Accepted", empty: "No suggestion has been accepted yet." },
  { status: "rejected", label: "Not accepted", empty: "No suggestion has been turned down yet." },
];

export function ReviewQueue() {
  const [status, setStatus] = useState<Status>("pending");
  return (
    <div className="space-y-6">
      <div role="group" aria-label="Show suggestions" className="flex flex-wrap gap-2">
        {filters.map((filter) => (
          <button
            key={filter.status}
            type="button"
            aria-pressed={filter.status === status}
            onClick={() => setStatus(filter.status)}
            className="min-h-11 cursor-pointer rounded-xl border border-border bg-surface px-4 text-sm font-medium text-text hover:bg-mint focus-visible:outline-2 focus-visible:outline-primary aria-pressed:border-primary aria-pressed:bg-mint aria-pressed:text-primary"
          >
            {filter.label}
          </button>
        ))}
      </div>
      <SuggestionsWithStatus key={status} status={status} />
    </div>
  );
}

/** The page where an admin can make the suggested change. */
function FixLink({ suggestion: { type, stop, route } }: { suggestion: AdminSuggestion }) {
  const target = stop
    ? { href: `/admin/stops/${stop.id}`, label: "Edit this stop" }
    : route
      ? { href: `/admin/routes/${route.id}`, label: "Edit this route" }
      : type === "missing_stop"
        ? { href: "/admin/stops/new", label: "Add a stop" }
        : type === "missing_route"
          ? { href: "/admin/routes/new", label: "Add a route" }
          : null;
  if (!target) return null;
  return (
    <Link
      href={target.href}
      className="inline-flex min-h-11 items-center rounded text-sm font-semibold text-primary underline focus-visible:outline-2 focus-visible:outline-primary"
    >
      {target.label}
    </Link>
  );
}

type ListState = { kind: "loading" | "error" } | { kind: "loaded"; total: number; suggestions: AdminSuggestion[] };

const doneMessages = {
  approved: "Accepted. The sender can see your decision.",
  rejected: "Not accepted. The sender can see your decision.",
  "already reviewed": "That suggestion was already reviewed or removed, so your decision was not saved.",
};

function SuggestionsWithStatus({ status }: { status: Status }) {
  const [list, setList] = useState<ListState>({ kind: "loading" });
  // Changing this number loads the list again.
  const [version, setVersion] = useState(0);
  const [done, setDone] = useState<keyof typeof doneMessages>();
  const [moreFailed, setMoreFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchSuggestionsForReview(status, 0, controller.signal)
      .then((loaded) => setList({ kind: "loaded", ...loaded }))
      .catch(() => {
        if (!controller.signal.aborted) setList({ kind: "error" });
      });
    return () => controller.abort();
  }, [status, version]);

  async function showMore(shown: number) {
    setMoreFailed(false);
    try {
      const more = await fetchSuggestionsForReview(status, shown);
      setList((current) => {
        if (current.kind !== "loaded") return current;
        const known = new Set(current.suggestions.map((suggestion) => suggestion.id));
        const added = more.suggestions.filter((suggestion) => !known.has(suggestion.id));
        return { kind: "loaded", total: more.total, suggestions: [...current.suggestions, ...added] };
      });
    } catch {
      setMoreFailed(true);
    }
  }

  // Take one card away instead of loading the list again, so that replies
  // typed in other cards are kept.
  function finish(id: string, result: keyof typeof doneMessages) {
    setDone(result);
    setList((current) =>
      current.kind === "loaded"
        ? {
            kind: "loaded",
            total: current.total - 1,
            suggestions: current.suggestions.filter((suggestion) => suggestion.id !== id),
          }
        : current,
    );
  }

  const filter = filters.find((candidate) => candidate.status === status)!;
  return (
    <section aria-labelledby="review-list" className="space-y-4">
      <h2 id="review-list" className="font-heading text-xl font-semibold text-text">
        {filter.label}
        {list.kind === "loaded" && ` (${list.total})`}
      </h2>
      <div role="status">
        {done && <Notice kind={done === "already reviewed" ? "warning" : "info"}>{doneMessages[done]}</Notice>}
      </div>
      {list.kind === "loading" && <p className="text-muted">Loading…</p>}
      {list.kind === "error" && (
        <>
          <Notice kind="error">The suggestions could not be loaded.</Notice>
          <Button
            variant="quiet"
            onClick={() => {
              setList({ kind: "loading" });
              setVersion(version + 1);
            }}
          >
            Try again
          </Button>
        </>
      )}
      {list.kind === "loaded" && list.total === 0 && <p className="text-muted">{filter.empty}</p>}
      {list.kind === "loaded" && (
        <ul className="space-y-4">
          {list.suggestions.map((suggestion) => (
            <li key={suggestion.id}>
              <SuggestionCard suggestion={suggestion} senderName={suggestion.senderName}>
                {suggestion.status !== "rejected" && <FixLink suggestion={suggestion} />}
                {suggestion.status === "pending" && (
                  <ReviewForm suggestionId={suggestion.id} onDone={(result) => finish(suggestion.id, result)} />
                )}
              </SuggestionCard>
            </li>
          ))}
        </ul>
      )}
      {list.kind === "loaded" && list.suggestions.length < list.total && (
        <>
          {moreFailed && <Notice kind="error">More suggestions could not be loaded.</Notice>}
          <Button variant="quiet" onClick={() => showMore(list.suggestions.length)}>
            Show more
          </Button>
        </>
      )}
    </section>
  );
}
