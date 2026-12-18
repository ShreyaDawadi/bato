"use client";

import { useEffect, useState } from "react";
import { ApiError, fetchRouteForAdmin, type AdminRoute } from "@/lib/api";

export type RouteState =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error" }
  // formKey changes when a form has to start again with other details.
  | { kind: "loaded"; route: AdminRoute; formKey: string };

/** Loads one route. Use a key on the component, so another id starts again. */
export function useAdminRoute(id: string) {
  const [state, setState] = useState<RouteState>({ kind: "loading" });
  // Changing this number loads the route again.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchRouteForAdmin(id, controller.signal)
      .then((route) =>
        setState((current) =>
          // Coming back to the page loads the route again. If nobody changed
          // it, keep what was typed.
          current.kind === "loaded" && current.route.updatedAt === route.updatedAt
            ? current
            : { kind: "loaded", route, formKey: route.updatedAt },
        ),
      )
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const missing =
          error instanceof ApiError && (error.code === "ROUTE_NOT_FOUND" || error.code === "VALIDATION_ERROR");
        setState({ kind: missing ? "missing" : "error" });
      });
    return () => controller.abort();
  }, [id, attempt]);

  return {
    state,
    /** After saving: the form stays as it is, but works with the new version. */
    setRoute: (route: AdminRoute) =>
      setState((current) => (current.kind === "loaded" ? { ...current, route } : current)),
    reload: () => {
      setState({ kind: "loading" });
      setAttempt(attempt + 1);
    },
  };
}
