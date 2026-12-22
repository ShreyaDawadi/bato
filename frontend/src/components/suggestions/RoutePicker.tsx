"use client";

import { useNames, useText } from "@/i18n/navigation";
import { Combobox, type Choice } from "@/components/ui/Combobox";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { searchRoutes, type RouteName, type RouteSummary } from "@/lib/api";
import { routeText } from "./suggestionTypes";

type Props = {
  id: string;
  label: string;
  field: Choice<RouteName>;
  error?: string;
  onChange: (field: Choice<RouteName>) => void;
};

export function RoutePicker(props: Props) {
  const { routePicker } = useText();
  const names = useNames();
  return (
    <Combobox<RouteName, RouteSummary>
      {...props}
      text={routePicker}
      search={searchRoutes}
      toText={routeText}
      renderOption={(route) => (
        <>
          <span className="min-w-0">
            <span className="block font-medium text-text">{route.routeName}</span>
            <span className="block text-sm text-muted">
              {[route.directionLabel, names.vehicle(route.vehicleType), route.routeCode].filter(Boolean).join(" · ")}
            </span>
          </span>
          <VerificationBadge status={route.verificationStatus} />
        </>
      )}
    />
  );
}
