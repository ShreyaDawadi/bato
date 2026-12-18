"use client";

import { useRef, useState, type FormEvent } from "react";
import type { StopChoice } from "@/components/journey/StopPicker";
import { vehicles } from "@/components/routes/vehicles";
import { RoutePicker } from "@/components/suggestions/RoutePicker";
import { routeText } from "@/components/suggestions/suggestionTypes";
import { Button } from "@/components/ui/Button";
import type { Choice } from "@/components/ui/Combobox";
import { controlStyle, Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { TextField } from "@/components/ui/TextField";
import { ApiError, createRoute, updateRoute, type AdminRoute, type RouteInput, type RouteName } from "@/lib/api";
import { RouteStopsField, type StopRow } from "./RouteStopsField";
import { StatusField } from "./StatusField";

// The same limits as the API, which checks them again.
const NAME_MAX = 160;
const CODE_MAX = 20;
const STOPS_MAX = 200;

type Fields = {
  routeName: string;
  routeCode: string;
  vehicleType: string;
  directionLabel: string;
  stops: StopRow[];
  stopSearch: StopChoice;
  reverse: Choice<RouteName>;
  isActive: boolean;
  verificationStatus: RouteInput["verificationStatus"];
};
type Errors = { routeName?: string; directionLabel?: string; stops?: string; reverse?: string };

const toRows = (stops: AdminRoute["stops"]): StopRow[] => stops.map((stop, key) => ({ key, stop }));

export const emptyFields: Fields = {
  routeName: "",
  routeCode: "",
  vehicleType: "bus",
  directionLabel: "",
  stops: [],
  stopSearch: { text: "", item: null },
  reverse: { text: "", item: null },
  isActive: true,
  verificationStatus: "unverified",
};

export const fieldsOf = (route: AdminRoute): Fields => ({
  ...emptyFields,
  routeName: route.routeName,
  routeCode: route.routeCode ?? "",
  vehicleType: route.vehicleType.code,
  directionLabel: route.directionLabel,
  stops: toRows(route.stops),
  reverse: route.reverseRoute
    ? { text: routeText(route.reverseRoute), item: route.reverseRoute }
    : emptyFields.reverse,
  isActive: route.isActive,
  verificationStatus: route.verificationStatus === "demo" ? "unverified" : route.verificationStatus,
});

/** A first version of the way back: the same stops the other way round. */
export function returnFieldsOf(route: AdminRoute): Fields {
  const stops = route.stops.toReversed();
  return {
    ...fieldsOf(route),
    directionLabel: stops.length > 1 ? `${stops[0].name} to ${stops[stops.length - 1].name}`.slice(0, NAME_MAX) : "",
    stops: toRows(stops),
    reverse: { text: routeText(route), item: route },
    verificationStatus: "unverified",
  };
}

function check(fields: Fields): Errors {
  const errors: Errors = {};
  if ([...fields.routeName.trim()].length < 2) errors.routeName = "Write the name of the route.";
  if ([...fields.directionLabel.trim()].length < 2) errors.directionLabel = "Write where this bus goes.";
  const twice = fields.stops.find(({ stop }, index) => stop.id === fields.stops[index - 1]?.stop.id);
  if (fields.stopSearch.text.trim() !== "") {
    errors.stops = "Choose a stop from the list, or empty this field.";
  } else if (twice) {
    errors.stops = `${twice.stop.name} is listed twice in a row. Remove one.`;
  } else if (fields.stops.length > STOPS_MAX) {
    errors.stops = `A route can have at most ${STOPS_MAX} stops.`;
  } else if (fields.isActive && fields.stops.length < 2) {
    errors.stops = "Add at least two stops, or hide the route until it is complete.";
  }
  if (fields.reverse.text.trim() !== "" && !fields.reverse.item) {
    errors.reverse = "Choose a route from the list, or empty this field.";
  }
  return errors;
}

const errorFields = {
  routeName: "route-name",
  directionLabel: "route-direction",
  stops: "route-stop-search",
  reverse: "route-reverse",
} as const;

const LOGGED_OUT = "You are no longer logged in as an admin. Copy your changes, then log in again.";
const failures: Record<string, string> = {
  LOGIN_REQUIRED: LOGGED_OUT,
  ADMIN_ONLY: LOGGED_OUT,
  ROUTE_CHANGED: "Someone else changed this route while you were editing, so your changes were not saved.",
  REVERSE_TAKEN: "The return route you chose already belongs to another route. Remove that link first.",
  REVERSE_NOT_FOUND: "The return route you chose does not exist any more.",
  DEMO_ROUTE: "Demonstration routes are invented, so they cannot be a return route.",
  DEMO_STOP: "Demonstration stops are invented, so a real route cannot use them.",
};

type Props = {
  /** The route to change, or null to add one. */
  route: AdminRoute | null;
  initial: Fields;
  onSaved: (route: AdminRoute) => void;
  /** Loads the route again, after someone else changed it. */
  onReload?: () => void;
};

export function RouteForm({ route, initial, onSaved, onReload }: Props) {
  const [fields, setFields] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  /** The code of the API error, or "". */
  const [failure, setFailure] = useState("");
  const [saved, setSaved] = useState(false);
  const [sending, setSending] = useState(false);
  // State only changes at the next render; this stops a very fast second click.
  const busy = useRef(false);

  function change(changes: Partial<Fields>, error?: keyof Errors) {
    setFields((current) => ({ ...current, ...changes }));
    setSaved(false);
    setFailure("");
    if (error) setErrors((current) => ({ ...current, [error]: undefined }));
  }

  async function save(allowDuplicate: boolean) {
    if (busy.current) return;
    setFailure("");
    setSaved(false);
    const found = check(fields);
    setErrors(found);
    const first = (Object.keys(errorFields) as (keyof Errors)[]).find((name) => found[name]);
    if (first) {
      document.getElementById(errorFields[first])?.focus();
      return;
    }

    busy.current = true;
    setSending(true);
    const input: RouteInput = {
      routeName: fields.routeName,
      routeCode: fields.routeCode,
      vehicleType: fields.vehicleType,
      directionLabel: fields.directionLabel,
      reverseRouteId: fields.reverse.item?.id ?? null,
      stopIds: fields.stops.map(({ stop }) => stop.id),
      isActive: fields.isActive,
      verificationStatus: fields.verificationStatus,
      allowDuplicate,
    };
    try {
      onSaved(route ? await updateRoute(route.id, { ...input, updatedAt: route.updatedAt }) : await createRoute(input));
      setSaved(true);
    } catch (error) {
      setFailure(error instanceof ApiError ? error.code : "UNKNOWN"); // everything typed stays
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        void save(false);
      }}
      className="space-y-5 rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-6"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="route-name"
          label="Route name"
          autoComplete="off"
          maxLength={NAME_MAX}
          error={errors.routeName}
          value={fields.routeName}
          onChange={(event) => change({ routeName: event.target.value }, "routeName")}
        />
        <TextField
          id="route-code"
          label="Route number"
          hint="Leave it empty if there is none."
          autoComplete="off"
          maxLength={CODE_MAX}
          value={fields.routeCode}
          onChange={(event) => change({ routeCode: event.target.value })}
        />
        <TextField
          id="route-direction"
          label="Direction"
          hint="For example: first stop to last stop."
          autoComplete="off"
          maxLength={NAME_MAX}
          error={errors.directionLabel}
          value={fields.directionLabel}
          onChange={(event) => change({ directionLabel: event.target.value }, "directionLabel")}
        />
        <Field id="route-vehicle-type" label="Vehicle">
          <select
            id="route-vehicle-type"
            value={fields.vehicleType}
            onChange={(event) => change({ vehicleType: event.target.value })}
            className={`h-12 ${controlStyle}`}
          >
            {vehicles.map(({ code, label }) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <RouteStopsField
        rows={fields.stops}
        search={fields.stopSearch}
        error={errors.stops}
        onChange={(stops) => change({ stops }, "stops")}
        onSearch={(stopSearch) => change({ stopSearch }, "stops")}
      />

      <RoutePicker
        id="route-reverse"
        label="Return route (optional)"
        field={fields.reverse}
        error={errors.reverse}
        onChange={(reverse) => change({ reverse }, "reverse")}
      />

      <StatusField
        id="route-status"
        hint="Choose “Verified” only if someone has checked the stops and their order."
        value={fields.verificationStatus}
        onChange={(verificationStatus) => change({ verificationStatus })}
      />

      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium text-text">
        <input
          type="checkbox"
          checked={fields.isActive}
          onChange={(event) => change({ isActive: event.target.checked }, "stops")}
          className="h-5 w-5 accent-primary"
        />
        Show this route to the public
      </label>

      {failure === "ROUTE_EXISTS" ? (
        <div role="alert" className="space-y-3">
          <Notice kind="warning">
            Another route already has this name, direction and vehicle. Save it only if it really is a different route.
          </Notice>
          <Button variant="quiet" onClick={() => save(true)}>
            It is a different route, save it
          </Button>
        </div>
      ) : (
        failure && (
          <Notice kind="error">{failures[failure] ?? "The route could not be saved. Please try again."}</Notice>
        )
      )}
      {failure === "ROUTE_CHANGED" && (
        <Button variant="quiet" onClick={onReload}>
          Discard my changes and load the new version
        </Button>
      )}

      <div>
        <Button type="submit" className="w-full sm:w-auto">
          {sending ? "Saving…" : route ? "Save changes" : "Add route"}
        </Button>
        <div role="status" className="not-empty:mt-4">
          {saved && <Notice kind="info">Saved.</Notice>}
        </div>
      </div>
    </form>
  );
}
