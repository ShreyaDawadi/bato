"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Notice } from "@/components/ui/Notice";
import type { AdminRoute } from "@/lib/api";
import { emptyFields, returnFieldsOf, RouteForm } from "./RouteForm";
import { RouteLoadState } from "./RouteLoadState";
import { useAdminRoute } from "./useAdminRoute";

const linkStyle = "font-semibold text-primary underline";

/**
 * /admin/routes/new is an empty form. With ?return=ID it starts as the way
 * back of that route.
 */
export function NewRoute() {
  const router = useRouter();
  const returnOf = useSearchParams().get("return");
  const [added, setAdded] = useState<AdminRoute>();
  // A new number gives an empty form after each route.
  const [count, setCount] = useState(0);

  function handleSaved(route: AdminRoute) {
    setAdded(route);
    setCount(count + 1);
    if (returnOf) router.replace("/admin/routes/new");
    else window.scrollTo({ top: 0 });
  }

  return (
    <div>
      <div role="status" className="not-empty:mb-6">
        {added && (
          <Notice kind="info">
            Added{" "}
            <strong>
              {added.routeName} ({added.directionLabel})
            </strong>
            .{" "}
            <Link href={`/admin/routes/${added.id}`} className={linkStyle}>
              Edit it
            </Link>
            {!added.reverseRoute && (
              <>
                {" "}
                or{" "}
                <Link href={`/admin/routes/new?return=${added.id}`} className={linkStyle}>
                  add its return route
                </Link>
              </>
            )}
            .
          </Notice>
        )}
      </div>
      {returnOf ? (
        <ReturnForm key={returnOf} id={returnOf} onSaved={handleSaved} />
      ) : (
        <RouteForm key={count} route={null} initial={emptyFields} onSaved={handleSaved} />
      )}
    </div>
  );
}

function ReturnForm({ id, onSaved }: { id: string; onSaved: (route: AdminRoute) => void }) {
  const { state, reload } = useAdminRoute(id);
  if (state.kind !== "loaded") return <RouteLoadState state={state} onRetry={reload} />;
  return (
    <div className="space-y-6">
      <Notice kind="warning">
        These are the stops of <strong>{state.route.routeName}</strong> in the opposite order. Buses often use other
        stops on the way back, so check the list.
      </Notice>
      <RouteForm key={state.formKey} route={null} initial={returnFieldsOf(state.route)} onSaved={onSaved} />
    </div>
  );
}
