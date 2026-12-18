"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "@/components/account/SessionProvider";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { fetchSavedJourneys, unsaveJourney, type SavedJourney } from "@/lib/api";
import { JourneyLink } from "./JourneyLink";

/** Nothing for guests. The key starts again when someone else logs in. */
export function SavedJourneys() {
  const { user } = useSession();
  return user ? <List key={user.id} /> : null;
}

const keyOf = ({ from, to }: SavedJourney) => `${from.id}-${to.id}`;

function List() {
  const [journeys, setJourneys] = useState<SavedJourney[]>();
  const [failure, setFailure] = useState<"load" | "remove">();
  // Changing this number loads the list again.
  const [attempt, setAttempt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchSavedJourneys(controller.signal)
      .then((found) => {
        setJourneys(found);
        setFailure(undefined);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailure("load");
      });
    return () => controller.abort();
  }, [attempt]);

  async function remove(journey: SavedJourney) {
    setFailure(undefined);
    try {
      await unsaveJourney(journey.from.id, journey.to.id);
      heading.current?.focus(); // the button disappears
      setJourneys((current) => current?.filter((other) => keyOf(other) !== keyOf(journey)));
    } catch {
      setFailure("remove");
    }
  }

  if (!journeys && !failure) return null;
  return (
    <section aria-labelledby="saved-journeys" className="space-y-3">
      <h2
        id="saved-journeys"
        ref={heading}
        tabIndex={-1}
        className="font-heading text-xl font-semibold text-text focus:outline-none"
      >
        Saved journeys
      </h2>
      {failure === "load" && (
        <>
          <Notice kind="error">Your saved journeys could not be loaded.</Notice>
          <Button variant="quiet" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </Button>
        </>
      )}
      {failure === "remove" && <Notice kind="error">The journey could not be removed. Please try again.</Notice>}
      {journeys?.length === 0 && (
        <p className="text-muted">None yet. Search for a journey, then choose “Save journey”.</p>
      )}
      {journeys && journeys.length > 0 && (
        <ul className="space-y-2">
          {journeys.map((journey) => (
            <li key={keyOf(journey)} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                {journey.isAvailable ? (
                  <JourneyLink from={journey.from} to={journey.to} />
                ) : (
                  <p className="rounded-xl border border-border px-4 py-2 break-words text-muted">
                    {journey.from.name} to {journey.to.name}
                    <span className="block text-sm">One of these stops is not available at the moment.</span>
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label={`Remove ${journey.from.name} to ${journey.to.name}`}
                onClick={() => remove(journey)}
                className="h-11 w-11 shrink-0 cursor-pointer rounded-lg text-lg text-primary hover:bg-mint focus-visible:outline-2 focus-visible:outline-primary"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
