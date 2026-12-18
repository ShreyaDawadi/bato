"use client";

/**
 * Live development status of Bato's services.
 * Calls the real /api/v1/health endpoint — nothing here is hardcoded.
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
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
        setState({ kind: "error", message: "Bato cannot be reached at the moment. Please try again later." });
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
      className="card"
    >
      <div className="flex items-center justify-between">
        <h2 id="status-heading" className="section-title">
          Services
        </h2>
        <Button
          variant="quiet"
          onClick={() => {
            setState({ kind: "loading" });
            setAttempt((n) => n + 1);
          }}
        >
          Refresh
        </Button>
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
        <div className="mt-4">
          <Notice kind="error">{state.message}</Notice>
        </div>
      )}
      {h?.status === "degraded" && (
        <div className="mt-4">
          <Notice kind="warning">Some services are not available. Parts of Bato may not work.</Notice>
        </div>
      )}
    </section>
  );
}
