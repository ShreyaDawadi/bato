"use client";

import { Link, useNames, useRouter, useText } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { controlStyle, Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { TextField } from "@/components/ui/TextField";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { ApiError, listRoutes, type RouteListItem, type RoutePage } from "@/lib/api";
import { vehicles } from "./vehicles";

// Wait for a short pause in typing, so we do not send a request per letter.
const TYPING_PAUSE_MS = 300;

export function RoutesLoading() {
  const { routes } = useText();
  return (
    <p role="status" className="text-muted">
      {routes.loading}
    </p>
  );
}

/**
 * The filters live in the URL (/routes?q=...&vehicle=...&stop=...), so the back
 * button and shared links keep them. Ask Bato sets the stop.
 */
export function RouteList() {
  const router = useRouter();
  const { routes } = useText();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const vehicle = vehicles.find(({ code }) => code === params.get("vehicle"))?.code ?? "";
  const stop = params.get("stop") ?? "";
  const [text, setText] = useState(q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function show(filter: { q: string; vehicle: string }) {
    clearTimeout(timer.current);
    const used = Object.entries({ ...filter, stop }).filter(([, value]) => value !== "");
    const query = new URLSearchParams(used).toString();
    router.replace(query ? `/routes?${query}` : "/routes", { scroll: false });
  }

  return (
    <div className="space-y-6">
      <form
        role="search"
        aria-label={routes.searchLabel}
        onSubmit={(event) => {
          event.preventDefault();
          show({ q: text.trim(), vehicle });
        }}
        className="grid gap-4 sm:grid-cols-2"
      >
        <TextField
          id="route-text"
          label={routes.nameOrNumber}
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
        <Field id="route-vehicle" label={routes.vehicle}>
          <select
            id="route-vehicle"
            value={vehicle}
            onChange={(event) => show({ q: text.trim(), vehicle: event.target.value })}
            className={`h-12 ${controlStyle}`}
          >
            <option value="">{routes.allVehicles}</option>
            {vehicles.map(({ code }) => (
              <option key={code} value={code}>
                {routes.vehicles[code]}
              </option>
            ))}
          </select>
        </Field>
      </form>
      <Matches key={`${vehicle} ${stop} ${q}`} q={q} vehicleType={vehicle} stop={stop} />
    </div>
  );
}

type State =
  | { kind: "loading" }
  | { kind: "error"; unknownStop: boolean }
  | ({ kind: "loaded" } & RoutePage);

function Matches({ q, vehicleType, stop }: { q: string; vehicleType: string; stop: string }) {
  const text = useText();
  const names = useNames();
  const [state, setState] = useState<State>({ kind: "loading" });
  // Changing this number loads the list again.
  const [attempt, setAttempt] = useState(0);
  const [moreFailed, setMoreFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    listRoutes({ q, vehicleType, stop }, 0, controller.signal)
      .then((found) => setState({ kind: "loaded", ...found }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        // 400: an address that was typed or cut off.
        const unknownStop = stop !== "" && error instanceof ApiError && (error.code === "STOP_NOT_FOUND" || error.status === 400);
        setState({ kind: "error", unknownStop });
      });
    return () => controller.abort();
  }, [q, vehicleType, stop, attempt]);

  async function showMore(shown: RouteListItem[]) {
    setMoreFailed(false);
    try {
      const { routes, ...page } = await listRoutes({ q, vehicleType, stop }, shown.length);
      const known = new Set(shown.map((route) => route.id));
      setState({ kind: "loaded", ...page, routes: [...shown, ...routes.filter((route) => !known.has(route.id))] });
    } catch {
      setMoreFailed(true);
    }
  }

  if (state.kind === "loading") return <RoutesLoading />;
  // Leaves out only the stop: the fields above keep what they show.
  const others = new URLSearchParams(Object.entries({ q, vehicle: vehicleType }).filter(([, value]) => value !== ""));
  const allRoutes = (
    <Link href={others.size > 0 ? `/routes?${others}` : "/routes"} className="inline-flex min-h-11 items-center link">
      {text.route.allRoutes}
    </Link>
  );
  if (state.kind === "error" && state.unknownStop) {
    return (
      <div className="space-y-4">
        <Notice kind="error">{text.routes.unknownStop}</Notice>
        {allRoutes}
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <div className="space-y-4">
        <Notice kind="error">{text.routes.failed}</Notice>
        <Button
          variant="quiet"
          onClick={() => {
            setState({ kind: "loading" });
            setAttempt(attempt + 1);
          }}
        >
          {text.common.tryAgain}
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {state.stop && (
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <h2 className="min-w-0 text-lg font-semibold break-words text-text">
            {text.routes.atStop(names.stop(state.stop))}
          </h2>
          {allRoutes}
        </div>
      )}
      <p role="status" className="text-sm text-muted">
        {state.total === 0
          ? state.stop && q === "" && vehicleType === ""
            ? text.routes.noneAtStop
            : text.routes.none
          : text.routes.found(state.total)}
      </p>
      <ul className="space-y-3">
        {state.routes.map((route) => (
          <li key={route.id}>
            <Link
              href={`/routes/${route.id}`}
              className="block rounded-2xl border border-border bg-surface p-4 shadow-sm hover:border-primary"
            >
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold text-primary">{route.routeName}</span>
                {route.routeCode && <span className="text-sm text-muted">{route.routeCode}</span>}
                <VerificationBadge status={route.verificationStatus} />
              </span>
              <span className="block text-sm text-text">
                {names.vehicle(route.vehicleType)} · {text.common.direction(route.directionLabel)}
              </span>
              <span className="block text-sm text-muted">
                {route.firstStop === null
                  ? text.routes.noStops
                  : text.routes.firstToLast(
                      names.stop({ name: route.firstStop, nameNe: route.firstStopNe }),
                      names.stop({ name: route.lastStop!, nameNe: route.lastStopNe }),
                      route.totalStops,
                    )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {state.routes.length < state.total && (
        <>
          {moreFailed && <Notice kind="error">{text.routes.moreFailed}</Notice>}
          <Button variant="quiet" onClick={() => showMore(state.routes)}>
            {text.common.showMore}
          </Button>
        </>
      )}
    </div>
  );
}
