"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { controlStyle, describe, Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { TextField } from "@/components/ui/TextField";
import { ApiError, createStop, updateStop, type AdminStop, type StopAlias, type StopInput } from "@/lib/api";

// The same limits as the API, which checks them again.
const MAX_LENGTH = 120;
const MAX_ALIASES = 20;

type Fields = {
  name: string;
  nameNe: string;
  area: string;
  municipality: string;
  landmark: string;
  location: string;
  /** The key only tells the rows apart on this page. */
  aliases: (StopAlias & { key: number })[];
  isActive: boolean;
  verificationStatus: StopInput["verificationStatus"];
};

const toFields = (stop: AdminStop | null): Fields => ({
  name: stop?.name ?? "",
  nameNe: stop?.nameNe ?? "",
  area: stop?.area ?? "",
  municipality: stop?.municipality ?? "",
  landmark: stop?.landmark ?? "",
  location: stop?.location ? `${stop.location.latitude}, ${stop.location.longitude}` : "",
  aliases: (stop?.aliases ?? []).map((alias, key) => ({ ...alias, key })),
  isActive: stop?.isActive ?? true,
  verificationStatus:
    stop && stop.verificationStatus !== "demo" ? stop.verificationStatus : "unverified",
});

/** Reads "27.70, 85.30". Undefined when it is not a place in the valley. */
function parseLocation(text: string): StopInput["location"] | undefined {
  if (text.trim() === "") return null;
  const match = /^\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*$/.exec(text);
  if (!match) return undefined;
  const [latitude, longitude] = [Number(match[1]), Number(match[2])];
  const inValley = latitude >= 27.5 && latitude <= 27.9 && longitude >= 85.1 && longitude <= 85.6;
  return inValley ? { latitude, longitude } : undefined;
}

const LOCATION_HINT = "Latitude, then longitude, for example 27.70, 85.30. Leave it empty if you are not sure.";
const STATUS_HINT = "Choose “Verified” only if someone has checked that buses really stop here.";

const failures: Record<string, string> = {
  LOGIN_REQUIRED: "You are no longer logged in as an admin. Copy your changes, then log in again.",
  ADMIN_ONLY: "You are no longer logged in as an admin. Copy your changes, then log in again.",
  STOP_CHANGED: "Someone else changed this stop while you were editing, so your changes were not saved.",
};

type Props = {
  /** The stop to change, or null to add one. */
  stop: AdminStop | null;
  onSaved: (stop: AdminStop) => void;
  /** Loads the stop again, after someone else changed it. */
  onReload?: () => void;
};

export function StopForm({ stop, onSaved, onReload }: Props) {
  const [fields, setFields] = useState(() => toFields(stop));
  const [errors, setErrors] = useState<{ name?: string; location?: string }>({});
  /** The code of the API error, or "". */
  const [failure, setFailure] = useState("");
  const [saved, setSaved] = useState(false);
  const [sending, setSending] = useState(false);
  // State only changes at the next render; this stops a very fast second click.
  const busy = useRef(false);
  const nextKey = useRef(fields.aliases.length);

  const location = parseLocation(fields.location);

  function change(changes: Partial<Fields>) {
    setFields((current) => ({ ...current, ...changes }));
    setSaved(false);
    setFailure("");
    setErrors((current) => ({
      name: "name" in changes ? undefined : current.name,
      location: "location" in changes ? undefined : current.location,
    }));
  }
  const textField = (name: "name" | "nameNe" | "area" | "municipality" | "landmark" | "location") => ({
    id: `stop-${name}`,
    value: fields[name],
    maxLength: MAX_LENGTH,
    autoComplete: "off",
    onChange: (event: { target: { value: string } }) => change({ [name]: event.target.value }),
  });
  const changeAlias = (key: number, changes: Partial<StopAlias>) =>
    change({ aliases: fields.aliases.map((row) => (row.key === key ? { ...row, ...changes } : row)) });

  async function save(allowSameName: boolean) {
    if (busy.current) return;
    setFailure("");
    setSaved(false);
    const found = {
      name: [...fields.name.trim()].length < 2 ? "Write the name of the stop." : undefined,
      location: location === undefined ? "Write two numbers inside Kathmandu Valley, latitude first." : undefined,
    };
    setErrors(found);
    if (found.name || location === undefined) {
      document.getElementById(found.name ? "stop-name" : "stop-location")?.focus();
      return;
    }

    busy.current = true;
    setSending(true);
    const input: StopInput = {
      name: fields.name,
      nameNe: fields.nameNe,
      area: fields.area,
      municipality: fields.municipality,
      landmark: fields.landmark,
      location,
      // Rows left empty are ignored.
      aliases: fields.aliases
        .filter(({ alias }) => alias.trim() !== "")
        .map(({ alias, language }) => ({ alias, language })),
      isActive: fields.isActive,
      verificationStatus: fields.verificationStatus,
      allowSameName,
    };
    try {
      if (stop) {
        onSaved(await updateStop(stop.id, { ...input, updatedAt: stop.updatedAt }));
        setSaved(true);
      } else {
        onSaved(await createStop(input));
        setFields(toFields(null));
        document.getElementById("stop-name")?.focus();
      }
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
        <TextField label="Name" error={errors.name} {...textField("name")} />
        <TextField label="Nepali name" lang="ne" {...textField("nameNe")} />
        <TextField label="Area" {...textField("area")} />
        <TextField label="Municipality" {...textField("municipality")} />
      </div>
      <TextField label="Landmark" hint="Something nearby that is easy to see." {...textField("landmark")} />

      <div>
        <TextField label="Location" hint={LOCATION_HINT} error={errors.location} {...textField("location")} />
        {location && (
          <a
            href={`https://www.openstreetmap.org/?mlat=${location.latitude}&mlon=${location.longitude}#map=18/${location.latitude}/${location.longitude}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center rounded text-sm font-semibold text-primary underline focus-visible:outline-2 focus-visible:outline-primary"
          >
            Check this place on a map (new tab)
          </a>
        )}
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-text">Other names</legend>
        <p className="text-sm text-muted">Other spellings people use. They help in the search.</p>
        {fields.aliases.map(({ key, alias, language }, index) => (
          <div key={key} className="flex flex-wrap gap-2">
            <input
              id={`stop-alias-${key}`}
              aria-label={`Other name ${index + 1}`}
              value={alias}
              maxLength={MAX_LENGTH}
              autoComplete="off"
              onChange={(event) => changeAlias(key, { alias: event.target.value })}
              className={`h-12 min-w-40 flex-1 basis-40 ${controlStyle}`}
            />
            <select
              aria-label={`Language of other name ${index + 1}`}
              value={language}
              onChange={(event) => changeAlias(key, { language: event.target.value as StopAlias["language"] })}
              className={`h-12 max-w-48 ${controlStyle}`}
            >
              <option value="en">English</option>
              <option value="ne">Nepali</option>
              <option value="ne-Latn">Romanized Nepali</option>
            </select>
            <Button
              variant="quiet"
              aria-label={`Remove other name ${index + 1}`}
              onClick={() => {
                change({ aliases: fields.aliases.filter((row) => row.key !== key) });
                // The button disappears, so move on to one that stays.
                document.getElementById("stop-add-alias")?.focus();
              }}
            >
              Remove
            </Button>
          </div>
        ))}
        <Button
          id="stop-add-alias"
          variant="quiet"
          onClick={() => {
            if (fields.aliases.length >= MAX_ALIASES) return;
            change({ aliases: [...fields.aliases, { key: nextKey.current++, alias: "", language: "en" }] });
          }}
        >
          Add another name
        </Button>
        {fields.aliases.length >= MAX_ALIASES && (
          <p className="text-sm text-muted">A stop can have {MAX_ALIASES} other names.</p>
        )}
      </fieldset>

      <Field id="stop-status" label="How sure are we?" hint={STATUS_HINT}>
        <select
          {...describe({ id: "stop-status", hint: STATUS_HINT })}
          value={fields.verificationStatus}
          onChange={(event) =>
            change({ verificationStatus: event.target.value as StopInput["verificationStatus"] })
          }
          className={`h-12 ${controlStyle}`}
        >
          <option value="unverified">Not verified</option>
          <option value="community">Reported by users</option>
          <option value="verified">Verified</option>
        </select>
      </Field>

      <div className="space-y-3">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium text-text">
          <input
            type="checkbox"
            checked={fields.isActive}
            onChange={(event) => change({ isActive: event.target.checked })}
            className="h-5 w-5 accent-primary"
          />
          Show this stop to the public
        </label>
        {stop && !fields.isActive && stop.routeCount > 0 && (
          <Notice kind="warning">
            {stop.routeCount === 1 ? "1 route uses" : `${stop.routeCount} routes use`} this stop. A hidden stop
            disappears from those routes.
          </Notice>
        )}
      </div>

      {failure === "STOP_NAME_EXISTS" ? (
        <div role="alert" className="space-y-3">
          <Notice kind="warning">
            Another stop already has this name. Save it only if it is a different place, such as the other side of the
            road.
          </Notice>
          <Button variant="quiet" onClick={() => save(true)}>
            It is a different place, save it
          </Button>
        </div>
      ) : (
        failure && (
          <Notice kind="error">{failures[failure] ?? "The stop could not be saved. Please try again."}</Notice>
        )
      )}
      {failure === "STOP_CHANGED" && (
        <Button variant="quiet" onClick={onReload}>
          Discard my changes and load the new version
        </Button>
      )}

      <div>
        <Button type="submit" className="w-full sm:w-auto">
          {sending ? "Saving…" : stop ? "Save changes" : "Add stop"}
        </Button>
        <div role="status" className="not-empty:mt-4">
          {saved && <Notice kind="info">Saved.</Notice>}
        </div>
      </div>
    </form>
  );
}
