"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "@/components/account/SessionProvider";
import { savedText } from "@/components/layout/Offline";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { useNames, useText } from "@/i18n/navigation";
import { API_BASE, fetchSavedJourneys, journeysPath, unsaveJourney, type SavedJourney } from "@/lib/api";
import { readMaxWalk } from "@/lib/walkPreference";
import { JourneyLink } from "./JourneyLink";

/** Nothing for guests. The key starts again when someone else logs in. Without a
 * connection, the list saved on this device is shown, if there is one. */
export function SavedJourneys() {
  const { user, offline } = useSession();
  if (user) return <List key={user.id} />;
  return offline ? <List key="offline" offline /> : null;
}

/** While online, asks for the results of each saved journey, so that the service
 * worker has them when there is no connection (see public/sw.js). */
function keepForOffline(journeys: SavedJourney[]) {
  if (!navigator.serviceWorker?.controller) return;
  for (const { from, to, isAvailable } of journeys.slice(0, 10)) {
    if (isAvailable) fetch(`${API_BASE}${journeysPath(from.id, to.id, readMaxWalk())}`).catch(() => {});
  }
}

const keyOf = ({ from, to }: SavedJourney) => `${from.id}-${to.id}`;

function List({ offline = false }: { offline?: boolean }) {
  const text = useText();
  const { saved } = text;
  const names = useNames();
  const [journeys, setJourneys] = useState<SavedJourney[]>();
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [failure, setFailure] = useState<"load" | "remove">();
  // Changing this number loads the list again.
  const [attempt, setAttempt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchSavedJourneys(controller.signal)
      .then((found) => {
        setJourneys(found.journeys);
        setSavedAt(found.savedAt);
        setFailure(undefined);
        if (!found.savedAt) keepForOffline(found.journeys);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailure("load");
      });
    return () => controller.abort();
  }, [attempt]);

  // Offline and nothing on this device: say nothing, as for a guest.
  if (offline && failure === "load") return null;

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
        className="section-title focus:outline-none"
      >
        {saved.heading}
      </h2>
      {failure === "load" && (
        <>
          <Notice kind="error">{saved.failed}</Notice>
          <Button variant="quiet" onClick={() => setAttempt(attempt + 1)}>
            {text.common.tryAgain}
          </Button>
        </>
      )}
      {failure === "remove" && <Notice kind="error">{saved.removeFailed}</Notice>}
      {savedAt && <p className="text-sm text-muted">{savedText(text, savedAt)}</p>}
      {journeys?.length === 0 && (
        <p className="text-muted">{saved.none}</p>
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
                    {text.between(names.stop(journey.from), names.stop(journey.to))}
                    <span className="block text-sm">{saved.unavailable}</span>
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label={saved.remove(names.stop(journey.from), names.stop(journey.to))}
                onClick={() => remove(journey)}
                className="h-11 w-11 shrink-0 cursor-pointer rounded-lg text-lg text-primary hover:bg-lilac"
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
