"use client";

import { JourneyLink } from "./JourneyLink";
import { clearRecentSearches, useRecentSearches } from "./recentSearchStore";

export function RecentSearches() {
  const searches = useRecentSearches();
  if (searches.length === 0) return null;
  return (
    <section aria-labelledby="recent-searches" className="space-y-3">
      <div className="flex items-center justify-between gap-4">
        <h2 id="recent-searches" className="font-heading text-xl font-semibold text-text">
          Recent searches
        </h2>
        <button
          type="button"
          onClick={clearRecentSearches}
          className="min-h-11 cursor-pointer rounded px-2 text-sm font-semibold text-primary underline focus-visible:outline-2 focus-visible:outline-primary"
        >
          Clear
        </button>
      </div>
      <ul className="space-y-2">
        {searches.map(({ from, to }) => (
          <li key={`${from.id}-${to.id}`}>
            <JourneyLink from={from} to={to} />
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">Kept only in this browser.</p>
    </section>
  );
}
