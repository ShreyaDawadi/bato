"use client";

import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { Link, useNames, useText } from "@/i18n/navigation";
import type { RouteListItem } from "@/lib/api";

/** One route in a list; opens the page with its stops. */
export function RouteCard({ route }: { route: RouteListItem }) {
  const text = useText();
  const names = useNames();
  return (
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
  );
}
