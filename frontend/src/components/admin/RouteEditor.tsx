"use client";

import { Link } from "@/i18n/navigation";
import { useParams } from "next/navigation";
import { Notice } from "@/components/ui/Notice";
import { ChangeHistory } from "./ChangeHistory";
import { fieldsOf, RouteForm } from "./RouteForm";
import { RouteLoadState } from "./RouteLoadState";
import { useAdminRoute } from "./useAdminRoute";

const linkStyle =
  "inline-flex min-h-11 items-center link";

/** Reads the route id from the URL. The key starts again for another route. */
export function RouteEditor() {
  const { id } = useParams<{ id: string }>();
  return <Editor key={id} id={id} />;
}

function Editor({ id }: { id: string }) {
  const { state, setRoute, reload } = useAdminRoute(id);
  if (state.kind !== "loaded") return <RouteLoadState state={state} onRetry={reload} />;

  const { route, formKey } = state;
  if (route.verificationStatus === "demo") {
    return (
      <Notice kind="info">
        <strong>{route.routeName}</strong> is an invented route for demonstration, so it cannot be edited. Add real
        lines as new routes.
      </Notice>
    );
  }
  return (
    <div className="space-y-4">
      <RouteForm key={formKey} route={route} initial={fieldsOf(route)} onSaved={setRoute} onReload={reload} />
      <div className="flex flex-wrap gap-x-6">
        {route.reverseRoute ? (
          <Link href={`/admin/routes/${route.reverseRoute.id}`} className={linkStyle}>
            Edit the return route
          </Link>
        ) : (
          <Link href={`/admin/routes/new?return=${route.id}`} className={linkStyle}>
            Add the return route
          </Link>
        )}
        {route.isActive && (
          <Link href={`/routes/${route.id}`} className={linkStyle}>
            See the public page
          </Link>
        )}
      </div>
      <ChangeHistory subject="route" id={id} version={route.updatedAt} />
    </div>
  );
}
