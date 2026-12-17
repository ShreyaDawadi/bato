"use client";

/**
 * Live development status of Bato's services.
 * Calls the real /api/v1/health endpoint — nothing here is hardcoded.
 */
import { useEffect, useState } from "react";
import { fetchHealth, type SystemHealth } from "@/lib/api";

type State =
  | { kind: "loading" }
  | { kind: "loaded"; health: SystemHealth }
  | { kind: "error"; message: string };

const dot: Record<string, string> = {
  ok: "bg-success",
  unavailable: "bg-error",
  checking: "bg-border",
};

function Row({ label, status, detail }: { label: string; status: string; detail: string }) {
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <span className="flex items-center gap-3">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot[status] ?? dot.unavailable}`} aria-hidden />
        <span className="font-medium text-text">{label}</span>
      </span>
      <span className="text-right text-sm text-muted">{detail}</span>
    </li>
  );
}

export function SystemStatus() {
  const [state, setState] = useState<State>({ kind: "loading" });
  // Bumping this number re-runs the effect below, i.e. fetches again.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then((health) => setState({ kind: "loaded", health }))
      .catch((error: Error) => {
        if (error.name === "AbortError") return; // component unmounted or refreshed
        setState({ kind: "error", message: "Cannot reach the Bato API. Is the backend running on port 4000?" });
      });
    // Cancel the request if the component unmounts before it finishes.
    return () => controller.abort();
  }, [attempt]);

  const h = state.kind === "loaded" ? state.health : null;
  const db = h?.services.database;
  const ai = h?.services.aiService;

  return (
    <section
      aria-labelledby="status-heading"
      className="w-full rounded-2xl border border-border bg-surface p-6 shadow-sm"
    >
      <div className="flex items-center justify-between">
        <h2 id="status-heading" className="font-heading text-lg font-semibold text-text">
          System status
        </h2>
        <button
          type="button"
          onClick={() => {
            setState({ kind: "loading" });
            setAttempt((n) => n + 1);
          }}
          className="rounded-lg px-3 py-2 text-sm font-medium text-primary hover:bg-mint focus-visible:outline-2 focus-visible:outline-primary"
        >
          Refresh
        </button>
      </div>

      <ul className="mt-2 divide-y divide-border" aria-live="polite">
        <Row label="Frontend (Next.js)" status="ok" detail="Running" />
        <Row
          label="API (Express)"
          status={state.kind === "loading" ? "checking" : h ? "ok" : "unavailable"}
          detail={state.kind === "loading" ? "Checking…" : h ? `Up ${h.uptimeSeconds}s` : "Unreachable"}
        />
        <Row
          label="Database (PostgreSQL)"
          status={db?.status ?? (state.kind === "loading" ? "checking" : "unavailable")}
          detail={db?.status === "ok" ? `v${db.postgresVersion} · ${db.latencyMs} ms` : db ? "Unavailable" : "—"}
        />
        <Row
          label="PostGIS"
          status={db?.postgisVersion ? "ok" : state.kind === "loading" ? "checking" : "unavailable"}
          detail={db?.postgisVersion ? `v${db.postgisVersion}` : db ? "Not installed" : "—"}
        />
        <Row
          label="AI service (FastAPI)"
          status={ai?.status ?? (state.kind === "loading" ? "checking" : "unavailable")}
          detail={ai?.status === "ok" ? `v${ai.version} · ${ai.latencyMs} ms` : ai ? `Unavailable (${ai.reason})` : "—"}
        />
      </ul>

      {state.kind === "error" && (
        <p role="alert" className="mt-4 rounded-lg bg-error/10 p-3 text-sm text-error">
          {state.message}
        </p>
      )}
      {h?.status === "degraded" && (
        <p className="mt-4 rounded-lg bg-warning/10 p-3 text-sm text-warning">
          Route search will still work without the AI service; only Ask Bato needs it.
        </p>
      )}
    </section>
  );
}
