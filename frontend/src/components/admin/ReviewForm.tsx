"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { controlStyle, describe, Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { ApiError, reviewSuggestion } from "@/lib/api";

// The same limit as the API, which checks it again.
const NOTE_MAX = 1000;
const NOTE_HINT = "Optional. The sender can read it.";

type Decision = "approved" | "rejected";

type Props = {
  suggestionId: string;
  /** Called when this suggestion no longer waits for review. */
  onDone: (result: Decision | "already reviewed") => void;
};

export function ReviewForm({ suggestionId, onDone }: Props) {
  const id = useId();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [sending, setSending] = useState<Decision | null>(null);
  // State only changes at the next render; this stops a very fast second click.
  const busy = useRef(false);

  async function decide(decision: Decision) {
    if (busy.current) return;
    setFailure(undefined);
    if (note.trim().length > NOTE_MAX) {
      setError(`Use at most ${NOTE_MAX} characters. You have ${note.trim().length}.`);
      document.getElementById(`${id}-note`)?.focus();
      return;
    }
    busy.current = true;
    setSending(decision);
    try {
      await reviewSuggestion(suggestionId, { decision, note });
      onDone(decision);
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.code : "";
      if (code === "ALREADY_REVIEWED" || code === "SUGGESTION_NOT_FOUND") return onDone("already reviewed");
      setFailure(
        code === "LOGIN_REQUIRED" || code === "ADMIN_ONLY"
          ? "You are no longer logged in as an admin. Copy your reply, then log in again."
          : "The decision could not be saved. Please try again.",
      );
      busy.current = false;
      setSending(null);
    }
  }

  return (
    <div className="mt-4 space-y-4 border-t border-border pt-4">
      <Field id={`${id}-note`} label="Reply" hint={NOTE_HINT} error={error}>
        <textarea
          {...describe({ id: `${id}-note`, hint: NOTE_HINT, error })}
          rows={2}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
            setError(undefined);
          }}
          className={`py-3 ${controlStyle}`}
        />
      </Field>
      {failure && <Notice kind="error">{failure}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => decide("approved")}>{sending === "approved" ? "Saving…" : "Accept"}</Button>
        <Button variant="quiet" onClick={() => decide("rejected")}>
          {sending === "rejected" ? "Saving…" : "Do not accept"}
        </Button>
      </div>
    </div>
  );
}
