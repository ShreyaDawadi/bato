"use client";

/**
 * Text field that suggests stops while you type.
 * Follows the ARIA combobox pattern: focus stays in the field, arrow keys move
 * through the list, Enter chooses, Escape closes.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { searchStops, type Stop, type StopMatch } from "@/lib/api";

/** What is typed, and the stop it stands for once one is chosen from the list. */
export type StopField = { text: string; stop: Stop | null };

type Results = { kind: "loading" } | { kind: "error" } | { kind: "loaded"; stops: StopMatch[] };

type Props = {
  id: string;
  label: string;
  field: StopField;
  error?: string;
  onChange: (field: StopField) => void;
};

// Wait for a short pause in typing, so we do not send a request per letter.
const TYPING_PAUSE_MS = 250;

export function StopCombobox({ id, label, field, error, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Results>({ kind: "loading" });
  const [active, setActive] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const request = useRef<AbortController>(undefined);

  function cancelSearch() {
    clearTimeout(timer.current);
    request.current?.abort();
  }
  useEffect(() => cancelSearch, []);

  function search(text: string, delay: number) {
    cancelSearch();
    if (text.trim() === "") return setOpen(false);
    setOpen(true);
    setResults({ kind: "loading" });
    timer.current = setTimeout(() => {
      const controller = new AbortController();
      request.current = controller;
      searchStops(text, controller.signal)
        .then((stops) => {
          setResults({ kind: "loaded", stops });
          setActive(0);
        })
        .catch(() => {
          if (!controller.signal.aborted) setResults({ kind: "error" });
        });
    }, delay);
  }

  function choose(stop: Stop) {
    cancelSearch();
    setOpen(false);
    onChange({ text: stop.name, stop });
  }

  const stops = open && results.kind === "loaded" ? results.stops : [];

  function handleKeyDown(event: KeyboardEvent) {
    // Nepali and other input methods use Enter and arrows to build a word.
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (!open) search(field.text, 0);
      else if (stops.length > 0) setActive((active + step + stops.length) % stops.length);
    } else if (event.key === "Enter" && open) {
      event.preventDefault(); // choose from the list instead of sending the form
      const stop = stops[active];
      if (stop) choose(stop);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      cancelSearch();
      setOpen(false);
    }
  }

  const message =
    results.kind === "loading"
      ? "Searching…"
      : results.kind === "error"
        ? "Stops could not be loaded. Please try again."
        : results.stops.length === 0
          ? "No stop found. Check the spelling, or try part of the name."
          : null;

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-text">
        {label}
      </label>
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={stops[active] ? `${id}-option-${active}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        autoComplete="off"
        maxLength={100}
        placeholder="Type a stop name"
        value={field.text}
        onChange={(event) => {
          // Editing the text means the earlier choice no longer counts.
          onChange({ text: event.target.value, stop: null });
          search(event.target.value, TYPING_PAUSE_MS);
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          cancelSearch();
          setOpen(false);
        }}
        className="h-12 w-full rounded-xl border border-border bg-background px-4 text-base text-text placeholder:text-muted focus:outline-2 focus:outline-primary aria-invalid:border-error"
      />
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-error">
          {error}
        </p>
      )}

      <div
        hidden={!open}
        // Keep focus in the field when the list is pressed or scrolled.
        onMouseDown={(event) => event.preventDefault()}
        className="absolute inset-x-0 top-full z-10 mt-1 max-h-80 overflow-y-auto rounded-xl border border-border bg-surface shadow-lg"
      >
        {message && (
          // The box can cover the search button, so a click puts it away.
          <p onClick={() => setOpen(false)} className="px-4 py-3 text-sm text-muted">
            {message}
          </p>
        )}
        <ul id={`${id}-list`} role="listbox" aria-label={`${label} suggestions`}>
          {stops.map((stop, index) => {
            const place = [stop.landmark, stop.area, stop.municipality].filter(Boolean).join(", ");
            return (
              <li
                key={stop.id}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={index === active}
                ref={(element) => {
                  if (index === active) element?.scrollIntoView({ block: "nearest" });
                }}
                onMouseMove={() => setActive(index)}
                onClick={() => choose(stop)}
                className="flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 aria-selected:bg-mint"
              >
                <span className="min-w-0">
                  <span className="block font-medium text-text">
                    {stop.name}
                    {stop.nameNe && (
                      <span lang="ne" className="ml-2 font-nepali text-sm font-normal text-muted">
                        {stop.nameNe}
                      </span>
                    )}
                  </span>
                  {(stop.matchedAlias || place) && (
                    <span className="block text-sm text-muted">
                      {[stop.matchedAlias && `Also called ${stop.matchedAlias}`, place].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </span>
                <VerificationBadge status={stop.verificationStatus} />
              </li>
            );
          })}
        </ul>
      </div>
      <p role="status" className="sr-only">
        {open && (message ?? `${stops.length} ${stops.length === 1 ? "stop" : "stops"} found`)}
      </p>
    </div>
  );
}
