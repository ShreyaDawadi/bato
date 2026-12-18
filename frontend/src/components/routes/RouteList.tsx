"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { controlStyle, Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { TextField } from "@/components/ui/TextField";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { listRoutes, type RouteListItem } from "@/lib/api";

const vehicles = [
  { code: "bus", label: "Bus" },
  { code: "minibus", label: "Minibus" },
  { code: "microbus", label: "Microbus" },
  { code: "tempo", label: "Safa Tempo" },
];

// Wait for a short pause in typing, so we do not send a request per letter.
const TYPING_PAUSE_MS = 300;

export function RoutesLoading() {
  return (
    <p role="status" className="text-muted">
      Loading routes…
    </p>
  );
}

/**
 * The filters live in the URL (/routes?q=...&vehicle=...), so the back button
 * and shared links keep them.
 */
export function RouteList() {
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const vehicle = vehicles.find(({ code }) => code === params.get("vehicle"))?.code ?? "";
  const [text, setText] = useState(q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function show(filter: { q: string; vehicle: string }) {
    clearTimeout(timer.current);
    const used = Object.entries(filter).filter(([, value]) => value !== "");
    const query = new URLSearchParams(used).toString();
    router.replace(query ? `/routes?${query}` : "/routes", { scroll: false });
  }

  return (
    <div className="space-y-6">
      <form
        role="search"
        aria-label="Find a route"
        onSubmit={(event) => {
          event.preventDefault();
          show({ q: text.trim(), vehicle });
        }}
        className="grid gap-4 sm:grid-cols-2"
      >
        <TextField
          id="route-text"
          label="Route name or number"
          type="search"
          autoComplete="off"
          maxLength={100}
          value={text}
          onChange={(event) => {
            const next = event.target.value;
            setText(next);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => show({ q: next.trim(), vehicle }), TYPING_PAUSE_MS);
          }}
        />
        <Field id="route-vehicle" label="Vehicle">
          <select
            id="route-vehicle"
            value={vehicle}
            onChange={(event) => show({ q: text.trim(), vehicle: event.target.value })}
            className={`h-12 ${controlStyle}`}
          >
            <option value="">All vehicles</option>
            {vehicles.map(({ code, label }) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </form>
      <Matches key={`${vehicle} ${q}`} q={q} vehicleType={vehicle} />
    </div>
  );
}

type State =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "loaded"; total: number; routes: RouteListItem[] };

function Matches({ q, vehicleType }: { q: string; vehicleType: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  // Changing this number loads the list again.
  const [attempt, setAttempt] = useState(0);
  const [moreFailed, setMoreFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    listRoutes({ q, vehicleType }, 0, controller.signal)
      .then((found) => setState({ kind: "loaded", ...found }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ kind: "error" });
      });
    return () => controller.abort();
  }, [q, vehicleType, attempt]);

  async function showMore(shown: RouteListItem[]) {
    setMoreFailed(false);
    try {
      const { total, routes } = await listRoutes({ q, vehicleType }, shown.length);
      const known = new Set(shown.map((route) => route.id));
      setState({ kind: "loaded", total, routes: [...shown, ...routes.filter((route) => !known.has(route.id))] });
    } catch {
      setMoreFailed(true);
    }
  }

  if (state.kind === "loading") return <RoutesLoading />;
  if (state.kind === "error") {
    return (
      <div className="space-y-4">
        <Notice kind="error">The routes could not be loaded.</Notice>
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
        {state.total === 0
          ? "No route found. Try part of the name, or another vehicle."
          : `${state.total} ${state.total === 1 ? "route" : "routes"}. Each direction is listed separately.`}
      </p>
      <ul className="space-y-3">
        {state.routes.map((route) => (
          <li key={route.id}>
            <Link
              href={`/routes/${route.id}`}
              className="block rounded-2xl border border-border bg-surface p-4 shadow-sm hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold text-primary">{route.routeName}</span>
                {route.routeCode && <span className="text-sm text-muted">{route.routeCode}</span>}
                <VerificationBadge status={route.verificationStatus} />
              </span>
              <span className="block text-sm text-text">
                {route.vehicleType.nameEn} · Direction: {route.directionLabel}
              </span>
              <span className="block text-sm text-muted">
                {route.firstStop === null
                  ? "No stops recorded yet"
                  : `${route.firstStop} to ${route.lastStop} · ${route.totalStops} ${route.totalStops === 1 ? "stop" : "stops"}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {state.routes.length < state.total && (
        <>
          {moreFailed && <Notice kind="error">More routes could not be loaded.</Notice>}
          <Button variant="quiet" onClick={() => showMore(state.routes)}>
            Show more
          </Button>
        </>
      )}
    </div>
  );
}
