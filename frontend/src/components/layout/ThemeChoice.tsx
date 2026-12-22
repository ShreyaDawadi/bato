"use client";

import { useEffect, useId, useSyncExternalStore } from "react";
import { controlStyle } from "@/components/ui/Field";

/**
 * Light or dark colors, kept only in this browser. "Match device" is the
 * default and needs no script: globals.css follows prefers-color-scheme.
 * ThemeScript applies a saved choice before the page is drawn.
 */
export const THEME_KEY = "bato.theme";
type Theme = "device" | "light" | "dark";
const CHOICES: { value: Theme; label: string }[] = [
  { value: "device", label: "Match device" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** Runs before the page is drawn, so a saved choice of colors never flashes. */
const SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

/**
 * Put it first in <head>. In the page from the server it is a normal script, which
 * the browser runs at once. When React draws it again in the browser (for example
 * after an edit in development), it gets a type that is not JavaScript: such a
 * script never runs, and React only warns about scripts that would.
 * (next/script's "beforeInteractive" runs too late: after the first paint.)
 */
export function ThemeScript() {
  return (
    <script
      type={typeof window === "undefined" ? undefined : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: SCRIPT }}
    />
  );
}

function read(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "device";
  } catch {
    return "device"; // storage can be blocked
  }
}

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener); // a choice made in another tab
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Sets the colors of this page; "device" leaves them to globals.css. */
export function applyTheme(theme: Theme) {
  if (theme === "device") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}

function choose(theme: Theme) {
  try {
    if (theme === "device") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Without storage the choice lasts until the page is left.
  }
  applyTheme(theme);
  listeners.forEach((listener) => listener());
}

export function ThemeChoice() {
  const id = useId();
  const theme = useSyncExternalStore(subscribe, read, () => "device" as const);
  // Also follows a choice made in another tab.
  useEffect(() => applyTheme(theme), [theme]);
  return (
    <div className="mt-2 inline-flex items-center gap-2">
      <label htmlFor={id}>Colors</label>
      <select
        id={id}
        value={theme}
        onChange={(event) => choose(event.target.value as Theme)}
        className={`${controlStyle} min-h-11 w-auto text-sm`}
      >
        {CHOICES.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}
