"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSession } from "@/components/account/SessionProvider";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { ApiError, fetchSavedJourneys, saveJourney, unsaveJourney } from "@/lib/api";
import { journeyPath } from "./JourneyLink";

type Props = { from: string; to: string };

/** Saves or removes the journey on the results page. Guests are asked to log in. */
export function SaveJourney({ from, to }: Props) {
  const { user } = useSession();
  if (user === undefined) return null;
  if (user === null) {
    return (
      <Link
        href={`/login?${new URLSearchParams({ next: journeyPath(from, to) })}`}
        className="inline-flex min-h-11 items-center rounded font-semibold text-primary underline focus-visible:outline-2 focus-visible:outline-primary"
      >
        Log in to save this journey
      </Link>
    );
  }
  return <SaveButton key={user.id} from={from} to={to} />;
}

function explain(error: unknown): string {
  const code = error instanceof ApiError ? error.code : "";
  if (code === "TOO_MANY_SAVED") return "You have 50 saved journeys. Remove one on the homepage first.";
  if (code === "LOGIN_REQUIRED") return "Your login has ended. Please log in again.";
  return "That did not work. Please try again.";
}

function SaveButton({ from, to }: Props) {
  /** undefined: not known yet. */
  const [saved, setSaved] = useState<boolean>();
  const [failure, setFailure] = useState<string>();
  // Stops a very fast second click.
  const busy = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchSavedJourneys(controller.signal)
      .then((journeys) => setSaved(journeys.some((journey) => journey.from.id === from && journey.to.id === to)))
      .catch(() => {
        // Saving twice is harmless, so offer it when we could not find out.
        if (!controller.signal.aborted) setSaved(false);
      });
    return () => controller.abort();
  }, [from, to]);

  async function toggle() {
    if (busy.current) return;
    busy.current = true;
    setFailure(undefined);
    try {
      await (saved ? unsaveJourney(from, to) : saveJourney(from, to));
      setSaved(!saved);
    } catch (error) {
      setFailure(explain(error));
    } finally {
      busy.current = false;
    }
  }

  if (saved === undefined) return null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="quiet" onClick={toggle}>
          {saved ? "Remove from saved" : "Save journey"}
        </Button>
        <span role="status" className="text-sm text-muted">
          {saved && "Saved. You find it on the homepage."}
        </span>
      </div>
      {failure && <Notice kind="error">{failure}</Notice>}
    </div>
  );
}
