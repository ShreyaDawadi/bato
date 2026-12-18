"use client";

import { listRoutesForAdmin, type AdminFilter } from "@/lib/api";
import { AdminList } from "./AdminList";

async function load(filter: AdminFilter, offset: number, signal?: AbortSignal) {
  const { total, routes } = await listRoutesForAdmin(filter, offset, signal);
  return { total, items: routes };
}

export function AdminRouteList() {
  return (
    <AdminList
      noun={["route", "routes"]}
      searchLabel="Route name or number"
      path="/admin/routes"
      load={load}
      renderName={(route) => [route.routeName, route.routeCode].filter(Boolean).join(" · ")}
      renderDetails={(route) =>
        [
          route.vehicleType.nameEn,
          `Direction: ${route.directionLabel}`,
          `${route.stops.length} ${route.stops.length === 1 ? "stop" : "stops"}`,
          route.reverseRoute ? "" : "No return route",
        ]
          .filter(Boolean)
          .join(" · ")
      }
    />
  );
}
