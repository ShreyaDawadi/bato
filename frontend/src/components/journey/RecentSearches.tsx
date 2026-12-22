"use client";

import { useText } from "@/i18n/navigation";
import { JourneyLink } from "./JourneyLink";
import { clearRecentSearches, useRecentSearches } from "./recentSearchStore";

export function RecentSearches() {
  const searches = useRecentSearches();
  const { recent } = useText();
  if (searches.length === 0) return null;
  return (
    <section aria-labelledby="recent-searches" className="space-y-3">
      <div className="flex items-center justify-between gap-4">
        <h2 id="recent-searches" className="section-title">
          {recent.heading}
        </h2>
        <button
          type="button"
          onClick={clearRecentSearches}
          className="min-h-11 cursor-pointer rounded px-2 text-sm link"
        >
          {recent.clear}
        </button>
      </div>
      <ul className="space-y-2">
        {searches.map(({ from, to }) => (
          <li key={`${from.id}-${to.id}`}>
            <JourneyLink from={from} to={to} />
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">{recent.local}</p>
    </section>
  );
}
