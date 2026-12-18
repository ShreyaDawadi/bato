"use client";

import { StopName } from "@/components/ui/StopName";
import { listStopsForAdmin, type AdminFilter } from "@/lib/api";
import { AdminList } from "./AdminList";

async function load(filter: AdminFilter, offset: number, signal?: AbortSignal) {
  const { total, stops } = await listStopsForAdmin(filter, offset, signal);
  return { total, items: stops };
}

export function StopList() {
  return (
    <AdminList
      noun={["stop", "stops"]}
      searchLabel="Stop name"
      path="/admin/stops"
      load={load}
      renderName={(stop) => <StopName stop={stop} />}
      renderDetails={(stop) =>
        [
          [stop.landmark, stop.area, stop.municipality].filter(Boolean).join(", "),
          stop.location ? "" : "No location yet",
          `${stop.routeCount} ${stop.routeCount === 1 ? "route" : "routes"}`,
        ]
          .filter(Boolean)
          .join(" · ")
      }
    />
  );
}
