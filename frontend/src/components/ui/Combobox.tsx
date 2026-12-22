"use client";

/**
 * Text field that suggests matches while you type, e.g. stops or routes.
 * Follows the ARIA combobox pattern: focus stays in the field, arrow keys move
 * through the list, Enter chooses, Escape closes.
 */
import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { controlStyle } from "./Field";

/** What is typed, and the item it stands for once one is chosen from the list. */
export type Choice<T> = { text: string; item: T | null };

/** The messages around the list, in the language of the page. */
export type ComboboxText = {
  placeholder: string;
  searching: string;
  failed: string;
  none: string;
  found: (count: number) => string;
  suggestions: (label: string) => string;
};

type Results<T> = { kind: "loading" } | { kind: "error" } | { kind: "loaded"; items: T[] };

type Props<T, Found extends T> = {
  id: string;
  label: string;
  text: ComboboxText;
  field: Choice<T>;
  error?: string;
  onChange: (field: Choice<T>) => void;
  search: (text: string, signal: AbortSignal) => Promise<Found[]>;
  /** The text shown in the field after choosing. */
  toText: (item: Found) => string;
  renderOption: (item: Found) => ReactNode;
};

// Wait for a short pause in typing, so we do not send a request per letter.
const TYPING_PAUSE_MS = 250;

export function Combobox<T extends { id: string }, Found extends T>({
  id,
  label,
  text,
  field,
  error,
  onChange,
  search,
  toText,
  renderOption,
}: Props<T, Found>) {
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Results<Found>>({ kind: "loading" });
  const [active, setActive] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const request = useRef<AbortController>(undefined);
  const input = useRef<HTMLInputElement>(null);

  function cancelSearch() {
    clearTimeout(timer.current);
    request.current?.abort();
  }
  useEffect(() => cancelSearch, []);

  function startSearch(text: string, delay: number) {
    cancelSearch();
    if (text.trim() === "") return setOpen(false);
    setOpen(true);
    setResults({ kind: "loading" });
    timer.current = setTimeout(() => {
      const controller = new AbortController();
      request.current = controller;
      search(text, controller.signal)
        .then((items) => {
          setResults({ kind: "loaded", items });
          setActive(0);
        })
        .catch(() => {
          if (!controller.signal.aborted) setResults({ kind: "error" });
        });
    }, delay);
  }

  // On a slow connection people type before this code has arrived. React does
  // not report that text, so pick it up as soon as we can.
  const takeEarlyText = useEffectEvent(() => {
    const text = input.current?.value ?? "";
    if (text === field.text) return;
    onChange({ text, item: null });
    if (document.activeElement === input.current) startSearch(text, 0);
  });
  useEffect(() => takeEarlyText(), []);

  function choose(item: Found) {
    cancelSearch();
    setOpen(false);
    onChange({ text: toText(item), item });
  }

  const items = open && results.kind === "loaded" ? results.items : [];

  function handleKeyDown(event: KeyboardEvent) {
    // Nepali and other input methods use Enter and arrows to build a word.
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (!open) startSearch(field.text, 0);
      else if (items.length > 0) setActive((active + step + items.length) % items.length);
    } else if (event.key === "Enter" && open) {
      event.preventDefault(); // choose from the list instead of sending the form
      const item = items[active];
      if (item) choose(item);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      cancelSearch();
      setOpen(false);
    }
  }

  const message =
    results.kind === "loading"
      ? text.searching
      : results.kind === "error"
        ? text.failed
        : results.items.length === 0
          ? text.none
          : null;

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-text">
        {label}
      </label>
      <input
        ref={input}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={items[active] ? `${id}-option-${active}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        autoComplete="off"
        maxLength={100}
        placeholder={text.placeholder}
        value={field.text}
        onChange={(event) => {
          // Editing the text means the earlier choice no longer counts.
          onChange({ text: event.target.value, item: null });
          startSearch(event.target.value, TYPING_PAUSE_MS);
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          cancelSearch();
          setOpen(false);
        }}
        className={`h-12 ${controlStyle}`}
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
        className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-border bg-surface shadow-lg"
      >
        {message && (
          // The box can cover the search button, so a click puts it away.
          <p onClick={() => setOpen(false)} className="px-4 py-3 text-sm text-muted">
            {message}
          </p>
        )}
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={text.suggestions(label)}
          className="max-h-80 overflow-y-auto"
        >
          {items.map((item, index) => (
            <li
              key={item.id}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={index === active}
              ref={(element) => {
                if (index === active) element?.scrollIntoView({ block: "nearest" });
              }}
              onMouseMove={() => setActive(index)}
              onClick={() => choose(item)}
              className="flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 aria-selected:bg-lilac"
            >
              {renderOption(item)}
            </li>
          ))}
        </ul>
      </div>
      <p role="status" className="sr-only">
        {open && (message ?? text.found(items.length))}
      </p>
    </div>
  );
}
