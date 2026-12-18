import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import type { RouteState } from "./useAdminRoute";

type Props = { state: Exclude<RouteState, { kind: "loaded" }>; onRetry: () => void };

/** What to show while a route is not there (yet). */
export function RouteLoadState({ state, onRetry }: Props) {
  if (state.kind === "loading") {
    return (
      <p role="status" className="text-muted">
        Loading route…
      </p>
    );
  }
  if (state.kind === "missing") return <Notice kind="warning">This route does not exist.</Notice>;
  return (
    <div className="space-y-4">
      <Notice kind="error">This route could not be loaded.</Notice>
      <Button variant="quiet" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
