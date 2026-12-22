"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { ApiError, fetchStopForAdmin, type AdminStop } from "@/lib/api";
import { ChangeHistory } from "./ChangeHistory";
import { StopForm } from "./StopForm";

/** Reads the stop id from the URL. The key starts again for another stop. */
export function StopEditor() {
  const { id } = useParams<{ id: string }>();
  return <Editor key={id} id={id} />;
}

type State =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error" }
  // formKey changes when the form has to start again with other details.
  | { kind: "loaded"; stop: AdminStop; formKey: string };

function Editor({ id }: { id: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  // Changing this number loads the stop again.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchStopForAdmin(id, controller.signal)
      .then((stop) =>
        setState((current) =>
          // Coming back to this page loads the stop again. If nobody changed
          // it, keep what was typed.
          current.kind === "loaded" && current.stop.updatedAt === stop.updatedAt
            ? current
            : { kind: "loaded", stop, formKey: stop.updatedAt },
        ),
      )
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const missing =
          error instanceof ApiError && (error.code === "STOP_NOT_FOUND" || error.code === "VALIDATION_ERROR");
        setState({ kind: missing ? "missing" : "error" });
      });
    return () => controller.abort();
  }, [id, attempt]);

  function reload() {
    setState({ kind: "loading" });
    setAttempt(attempt + 1);
  }

  if (state.kind === "loading") {
    return (
      <p role="status" className="text-muted">
        Loading stop…
      </p>
    );
  }
  if (state.kind === "missing") return <Notice kind="warning">This stop does not exist.</Notice>;
  if (state.kind === "error") {
    return (
      <div className="space-y-4">
        <Notice kind="error">This stop could not be loaded.</Notice>
        <Button variant="quiet" onClick={reload}>
          Try again
        </Button>
      </div>
    );
  }
  if (state.stop.verificationStatus === "demo") {
    return (
      <Notice kind="info">
        <strong>{state.stop.name}</strong> is an invented stop for demonstration, so it cannot be edited. Add real
        places as new stops.
      </Notice>
    );
  }
  return (
    <div className="space-y-8">
      <StopForm
        key={state.formKey}
        stop={state.stop}
        onSaved={(stop) => setState({ ...state, stop })}
        onReload={reload}
      />
      <ChangeHistory subject="stop" id={id} version={state.stop.updatedAt} />
    </div>
  );
}
