"use client";

import { useSyncExternalStore } from "react";
import { MAX_WALK_METERS } from "./api";

/**
 * The logged-in user's longest walk, also kept in this browser: searches use it
 * at once, before the login is checked and without a connection, so that a
 * journey opened offline is found under the same address as before.
 */
const KEY = "bato.maxWalk";
const listeners = new Set<() => void>();

function read(): number {
  try {
    const stored = Number(localStorage.getItem(KEY));
    return localStorage.getItem(KEY) !== null && Number.isInteger(stored) && stored >= 0 && stored <= MAX_WALK_METERS
      ? stored
      : MAX_WALK_METERS;
  } catch {
    return MAX_WALK_METERS; // storage can be blocked
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener); // a change in another tab
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** null: nobody is logged in, so the default applies. */
export function storeMaxWalk(meters: number | null) {
  try {
    if (meters === null || meters >= MAX_WALK_METERS) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(meters));
  } catch {
    // Without storage, searches use the default until the login is known.
  }
  listeners.forEach((listener) => listener());
}

export const readMaxWalk = read;
export const useMaxWalk = () => useSyncExternalStore(subscribe, read, () => MAX_WALK_METERS);
