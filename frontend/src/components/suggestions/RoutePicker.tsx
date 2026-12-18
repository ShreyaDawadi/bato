import { Combobox, type Choice } from "@/components/ui/Combobox";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { searchRoutes, type RouteSummary } from "@/lib/api";
import { routeText } from "./suggestionTypes";

type Props = {
  id: string;
  label: string;
  field: Choice<RouteSummary>;
  error?: string;
  onChange: (field: Choice<RouteSummary>) => void;
};

export function RoutePicker(props: Props) {
  return (
    <Combobox<RouteSummary, RouteSummary>
      {...props}
      noun={["route", "routes"]}
      search={searchRoutes}
      toText={routeText}
      renderOption={(route) => (
        <>
          <span className="min-w-0">
            <span className="block font-medium text-text">{route.routeName}</span>
            <span className="block text-sm text-muted">
              {[route.directionLabel, route.vehicleType.nameEn, route.routeCode].filter(Boolean).join(" · ")}
            </span>
          </span>
          <VerificationBadge status={route.verificationStatus} />
        </>
      )}
    />
  );
}
