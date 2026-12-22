"use client";

import { Link, useText } from "@/i18n/navigation";
import type { Text } from "@/i18n/text";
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
  const { save } = useText();
  if (user === undefined) return null;
  if (user === null) {
    return (
      <Link
        href={`/login?${new URLSearchParams({ next: journeyPath(from, to) })}`}
        className="inline-flex min-h-11 items-center link"
      >
        {save.logIn}
      </Link>
    );
  }
  return <SaveButton key={user.id} from={from} to={to} />;
}

function explain({ save }: Text, error: unknown): string {
  const code = error instanceof ApiError ? error.code : "";
  if (code === "TOO_MANY_SAVED") return save.tooMany;
  if (code === "LOGIN_REQUIRED") return save.loginEnded;
  return save.failed;
}

function SaveButton({ from, to }: Props) {
  const text = useText();
  /** undefined: not known yet. */
  const [saved, setSaved] = useState<boolean>();
  const [failure, setFailure] = useState<string>();
  // Stops a very fast second click.
  const busy = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchSavedJourneys(controller.signal)
      .then(({ journeys }) => setSaved(journeys.some((journey) => journey.from.id === from && journey.to.id === to)))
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
      setFailure(explain(text, error));
    } finally {
      busy.current = false;
    }
  }

  if (saved === undefined) return null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="quiet" onClick={toggle}>
          {saved ? text.save.remove : text.save.save}
        </Button>
        <span role="status" className="text-sm text-muted">
          {saved && text.save.saved}
        </span>
      </div>
      {failure && <Notice kind="error">{failure}</Notice>}
    </div>
  );
}
