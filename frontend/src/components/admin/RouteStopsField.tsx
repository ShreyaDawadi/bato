"use client";

import { useRef, useState } from "react";
import { StopPicker, type StopChoice } from "@/components/journey/StopPicker";
import { controlStyle, Field } from "@/components/ui/Field";
import { StopName } from "@/components/ui/StopName";
import type { Stop } from "@/lib/api";
import { HiddenBadge } from "./AdminList";

/** The key tells the rows apart, because a circular route repeats a stop. */
export type StopRow = { key: number; stop: Stop & { isActive?: boolean } };

type Props = {
  rows: StopRow[];
  /** Text left in the search field, which is not part of the route. */
  search: StopChoice;
  error?: string;
  onChange: (rows: StopRow[]) => void;
  onSearch: (search: StopChoice) => void;
};

const focusLater = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

/** The ordered stops of a route: add one anywhere, move and remove. */
export function RouteStopsField({ rows, search, error, onChange, onSearch }: Props) {
  // New stops go after the row with this key, or to the start or end.
  const [place, setPlace] = useState<number | "start" | "end">("end");
  const [demo, setDemo] = useState<string>();
  const nextKey = useRef(Math.max(-1, ...rows.map((row) => row.key)) + 1);

  // The chosen row may have been removed.
  const at = place === "start" ? 0 : rows.findIndex((row) => row.key === place) + 1 || rows.length;
  const placeValue = place === "start" || rows.some((row) => row.key === place) ? place : "end";

  function add(stop: Stop) {
    const key = nextKey.current++;
    onChange([...rows.slice(0, at), { key, stop }, ...rows.slice(at)]);
    // The next stop goes after this one, so several can be added in a row.
    if (placeValue !== "end") setPlace(key);
  }

  function move(index: number, step: 1 | -1) {
    const other = index + step;
    if (!rows[other]) return;
    const next = [...rows];
    [next[index], next[other]] = [next[other], next[index]];
    onChange(next);
    // Moving a row in the page takes the focus away from its button.
    focusLater(`route-stop-${step === 1 ? "down" : "up"}-${rows[index].key}`);
  }

  const buttonStyle =
    "h-11 w-11 shrink-0 cursor-pointer rounded-lg text-lg text-primary hover:bg-mint focus-visible:outline-2 focus-visible:outline-primary aria-disabled:cursor-default aria-disabled:text-border aria-disabled:hover:bg-transparent";
  return (
    <fieldset className="space-y-4">
      <legend className="text-sm font-semibold text-text">Stops in travel order</legend>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">No stops yet. Add the first one below.</p>
      ) : (
        <ol className="divide-y divide-border rounded-xl border border-border">
          {rows.map(({ key, stop }, index) => (
            <li key={key} className="flex items-center gap-1 py-1 pr-1 pl-3">
              <span className="w-7 shrink-0 text-sm text-muted">{index + 1}.</span>
              <span className="min-w-0 flex-1 break-words text-text">
                <StopName stop={stop} /> {stop.isActive === false && <HiddenBadge />}
              </span>
              <button
                id={`route-stop-up-${key}`}
                type="button"
                aria-label={`Move ${stop.name} up`}
                aria-disabled={index === 0}
                onClick={() => move(index, -1)}
                className={buttonStyle}
              >
                ↑
              </button>
              <button
                id={`route-stop-down-${key}`}
                type="button"
                aria-label={`Move ${stop.name} down`}
                aria-disabled={index === rows.length - 1}
                onClick={() => move(index, 1)}
                className={buttonStyle}
              >
                ↓
              </button>
              <button
                type="button"
                aria-label={`Remove ${stop.name}`}
                onClick={() => {
                  onChange(rows.filter((row) => row.key !== key));
                  focusLater("route-stop-search"); // this button disappears
                }}
                className={buttonStyle}
              >
                ×
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <StopPicker
          id="route-stop-search"
          label="Add a stop"
          field={search}
          error={demo ?? error}
          onChange={(field) => {
            setDemo(undefined);
            if (field.item?.verificationStatus === "demo") {
              setDemo("Demonstration stops are invented, so a real route cannot use them.");
              onSearch({ text: field.text, item: null });
            } else if (field.item) {
              add(field.item);
              onSearch({ text: "", item: null });
            } else {
              onSearch(field);
            }
          }}
        />
        {rows.length > 0 && (
          <Field id="route-stop-place" label="Where?">
            <select
              id="route-stop-place"
              value={placeValue}
              onChange={({ target: { value } }) =>
                setPlace(value === "start" || value === "end" ? value : Number(value))
              }
              className={`h-12 ${controlStyle}`}
            >
              <option value="end">At the end</option>
              <option value="start">At the start</option>
              {rows.map(({ key, stop }, index) => (
                <option key={key} value={key}>
                  After {index + 1}. {stop.name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
    </fieldset>
  );
}
