"use client";

import { Link, useNames, useText } from "@/i18n/navigation";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { StopMap } from "@/components/map/StopMap";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { StopName } from "@/components/ui/StopName";
import { TrustNotice } from "@/components/ui/TrustNotice";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { ApiError, fetchRoute, type RouteDetails } from "@/lib/api";

const linkStyle =
  "inline-flex min-h-11 items-center link";

export function RouteLoading() {
  const { route } = useText();
  return (
    <p role="status" className="text-muted">
      {route.loading}
    </p>
  );
}

/** Reads the route id from the URL. The key starts again for another route. */
export function RouteView() {
  const { id } = useParams<{ id: string }>();
  return <Route key={id} id={id} />;
}

type State = { kind: "loading" | "missing" | "error" } | { kind: "loaded"; route: RouteDetails };

function Route({ id }: { id: string }) {
  const text = useText();
  const names = useNames();
  const [state, setState] = useState<State>({ kind: "loading" });
  // Changing this number loads the route again.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchRoute(id, controller.signal)
      .then((route) => setState({ kind: "loaded", route }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const missing =
          error instanceof ApiError && (error.code === "ROUTE_NOT_FOUND" || error.code === "VALIDATION_ERROR");
        setState({ kind: missing ? "missing" : "error" });
      });
    return () => controller.abort();
  }, [id, attempt]);

  if (state.kind === "loading") return <RouteLoading />;
  if (state.kind !== "loaded") {
    return (
      <div className="space-y-4">
        <h1 className="page-title">
          {state.kind === "missing" ? text.route.notFound : text.route.pageTitle}
        </h1>
        {state.kind === "missing" ? (
          <p className="text-muted">{text.route.gone}</p>
        ) : (
          <>
            <Notice kind="error">{text.route.failed}</Notice>
            <Button
              variant="quiet"
              onClick={() => {
                setState({ kind: "loading" });
                setAttempt(attempt + 1);
              }}
            >
              {text.common.tryAgain}
            </Button>
          </>
        )}
      </div>
    );
  }

  const { route } = state;
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="page-title">{route.routeName}</h1>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted">
          {[route.routeCode, names.vehicle(route.vehicleType), text.common.direction(route.directionLabel)].filter(Boolean).join(" · ")}
          <VerificationBadge status={route.verificationStatus} />
        </p>
        {route.lastVerifiedAt && (
          <p className="text-sm text-muted">
            {text.route.lastChecked}{" "}
            <time dateTime={route.lastVerifiedAt}>
              {new Intl.DateTimeFormat(text.locale, { dateStyle: "medium" }).format(new Date(route.lastVerifiedAt))}
            </time>
          </p>
        )}
      </div>

      <TrustNotice statuses={[route.verificationStatus, ...route.stops.map((stop) => stop.verificationStatus)]} />

      {route.stops.length > 0 && (
        <section aria-labelledby="route-map" className="card">
          <h2 id="route-map" className="mb-4 font-heading text-lg font-semibold text-text">
            {text.route.map}
          </h2>
          <StopMap label={text.map.route(route.routeName)} lines={[{ kind: "ride", stops: route.stops }]} />
        </section>
      )}

      <section
        aria-labelledby="route-stops"
        className="card"
      >
        <h2 id="route-stops" className="mb-4 font-heading text-lg font-semibold text-text">
          {text.route.stops}
        </h2>
        {route.stops.length === 0 ? (
          <p className="text-muted">{text.route.noStops}</p>
        ) : (
          <ol>
            {route.stops.map((stop, index) => {
              const last = index === route.stops.length - 1;
              const place = [stop.landmark, stop.area, stop.municipality].filter(Boolean).join(", ");
              return (
                // A circular route can pass a stop twice, so the id alone is not unique.
                <li key={`${index}-${stop.id}`} className="grid grid-cols-[1.25rem_1fr] gap-3">
                  <span aria-hidden className="flex flex-col items-center">
                    <span
                      className={`mt-1 h-4 w-4 shrink-0 rounded-full border-4 bg-surface ${index === 0 || last ? "border-primary" : "border-secondary"}`}
                    />
                    {!last && <span className="mt-1 flex-1 border-l-4 border-dotted border-secondary" />}
                  </span>
                  <div className={last ? "" : "pb-5"}>
                    <p className="font-medium text-text">
                      <StopName stop={stop} />
                    </p>
                    {place && <p className="text-sm text-muted">{place}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <div className="flex flex-wrap gap-x-6">
        {route.reverseRouteId && (
          <Link href={`/routes/${route.reverseRouteId}`} className={linkStyle}>
            {text.route.returnRoute}
          </Link>
        )}
        <Link href={`/suggestions?type=wrong_route&route=${route.id}`} className={linkStyle}>
          {text.common.reportMistake}
        </Link>
      </div>
    </div>
  );
}
