"use client";

import { useSyncExternalStore } from "react";
import type { Stop } from "@/lib/api";

/**
 * The last searches, kept only in this browser. They work without an account,
 * and Bato's server never stores where someone travels.
 */
type StopName = Pick<Stop, "id" | "name"> & { nameNe?: string | null };
export type RecentSearch = { from: StopName; to: StopName };

const STORAGE_KEY = "bato.recentSearches";
const MAX_SEARCHES = 5;
const NONE: RecentSearch[] = [];

const isStopName = (value: unknown): value is StopName =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as StopName).id === "string" &&
  typeof (value as StopName).name === "string" &&
  ((value as StopName).nameNe == null || typeof (value as StopName).nameNe === "string");

/** Anything can be in browser storage, so check it. */
function parse(text: string | null): RecentSearch[] {
  if (!text) return NONE;
  try {
    const value: unknown = JSON.parse(text);
    if (!Array.isArray(value)) return NONE;
    return value.filter((entry) => isStopName(entry?.from) && isStopName(entry?.to)).slice(0, MAX_SEARCHES);
  } catch {
    return NONE;
  }
}

// React needs the same array as long as nothing changed.
let lastText: string | null = null;
let lastSearches = NONE;

function read(): RecentSearch[] {
  let text: string | null = null;
  try {
    text = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage can be blocked; then there are simply no recent searches.
  }
  if (text !== lastText) {
    lastText = text;
    lastSearches = parse(text);
  }
  return lastSearches;
}

const listeners = new Set<() => void>();

function write(searches: RecentSearch[]) {
  try {
    if (searches.length === 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(searches));
  } catch {
    // Blocked or full storage must not break the search.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener); // changes made in another tab
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export const useRecentSearches = () => useSyncExternalStore(subscribe, read, () => NONE);

export function addRecentSearch(from: StopName, to: StopName) {
  const others = read().filter((search) => search.from.id !== from.id || search.to.id !== to.id);
  const keep = ({ id, name, nameNe }: StopName) => ({ id, name, nameNe: nameNe ?? null });
  const search = { from: keep(from), to: keep(to) };
  write([search, ...others].slice(0, MAX_SEARCHES));
}

export const clearRecentSearches = () => write([]);
