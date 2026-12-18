"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { controlStyle, Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { StopName } from "@/components/ui/StopName";
import { TextField } from "@/components/ui/TextField";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { listStopsForAdmin, type AdminStop } from "@/lib/api";

const filters = {
  all: { label: "All stops", status: "", active: "" },
  unverified: { label: "Not verified", status: "unverified", active: "" },
  community: { label: "Reported by users", status: "community", active: "" },
  verified: { label: "Verified", status: "verified", active: "" },
  hidden: { label: "Hidden from the public", status: "", active: "false" },
};
type FilterName = keyof typeof filters;

// Wait for a short pause in typing, so we do not send a request per letter.
const TYPING_PAUSE_MS = 300;

export function StopList() {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<FilterName>("all");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="space-y-6">
      <Link
        href="/admin/stops/new"
        className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-semibold text-white hover:bg-primary-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Add a stop
      </Link>
      <form
        role="search"
        aria-label="Find a stop"
        onSubmit={(event) => {
          event.preventDefault();
          clearTimeout(timer.current);
          setQ(text.trim());
        }}
        className="grid gap-4 sm:grid-cols-2"
      >
        <TextField
          id="admin-stop-text"
          label="Stop name"
          type="search"
          autoComplete="off"
          maxLength={100}
          value={text}
          onChange={(event) => {
            const next = event.target.value;
            setText(next);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => setQ(next.trim()), TYPING_PAUSE_MS);
          }}
        />
        <Field id="admin-stop-filter" label="Show">
          <select
            id="admin-stop-filter"
            value={filter}
            onChange={(event) => setFilter(event.target.value as FilterName)}
            className={`h-12 ${controlStyle}`}
          >
            {Object.entries(filters).map(([name, { label }]) => (
              <option key={name} value={name}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </form>
      <Matches key={`${filter} ${q}`} q={q} filter={filter} />
    </div>
  );
}

type State = { kind: "loading" } | { kind: "error" } | { kind: "loaded"; total: number; stops: AdminStop[] };

function Matches({ q, filter }: { q: string; filter: FilterName }) {
  const { status, active } = filters[filter];
  const [state, setState] = useState<State>({ kind: "loading" });
  // Changing this number loads the list again.
  const [attempt, setAttempt] = useState(0);
  const [moreFailed, setMoreFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    listStopsForAdmin({ q, status, active }, 0, controller.signal)
      .then((found) => setState({ kind: "loaded", ...found }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ kind: "error" });
      });
    return () => controller.abort();
  }, [q, status, active, attempt]);

  async function showMore(shown: AdminStop[]) {
    setMoreFailed(false);
    try {
      const { total, stops } = await listStopsForAdmin({ q, status, active }, shown.length);
      const known = new Set(shown.map((stop) => stop.id));
      setState({ kind: "loaded", total, stops: [...shown, ...stops.filter((stop) => !known.has(stop.id))] });
    } catch {
      setMoreFailed(true);
    }
  }

  if (state.kind === "loading") {
    return (
      <p role="status" className="text-muted">
        Loading stops…
      </p>
    );
  }
  if (state.kind === "error") {
    return (
      <div className="space-y-4">
        <Notice kind="error">The stops could not be loaded.</Notice>
        <Button
          variant="quiet"
          onClick={() => {
            setState({ kind: "loading" });
            setAttempt(attempt + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <p role="status" className="text-sm text-muted">
        {state.total === 0 ? "No stop found." : `${state.total} ${state.total === 1 ? "stop" : "stops"}`}
      </p>
      <ul className="space-y-3">
        {state.stops.map((stop) => {
          const place = [stop.landmark, stop.area, stop.municipality].filter(Boolean).join(", ");
          return (
            <li key={stop.id}>
              <Link
                href={`/admin/stops/${stop.id}`}
                className="block rounded-2xl border border-border bg-surface p-4 shadow-sm hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-text">
                  <StopName stop={stop} />
                  <VerificationBadge status={stop.verificationStatus} />
                  {!stop.isActive && (
                    <span className="rounded-full bg-border px-2 py-0.5 text-xs font-medium text-text">Hidden</span>
                  )}
                </span>
                <span className="block text-sm break-words text-muted">
                  {[
                    place,
                    stop.location ? "" : "No location yet",
                    `${stop.routeCount} ${stop.routeCount === 1 ? "route" : "routes"}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {state.stops.length < state.total && (
        <>
          {moreFailed && <Notice kind="error">More stops could not be loaded.</Notice>}
          <Button variant="quiet" onClick={() => showMore(state.stops)}>
            Show more
          </Button>
        </>
      )}
    </div>
  );
}
