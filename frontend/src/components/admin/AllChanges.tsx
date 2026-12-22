"use client";

import { useState } from "react";
import type { ChangeSubject } from "@/lib/api";
import { ChangeList } from "./ChangeList";

const filters: { subject: ChangeSubject | undefined; label: string; empty: string }[] = [
  { subject: undefined, label: "Everything", empty: "Nothing has been changed yet." },
  { subject: "stop", label: "Stops", empty: "No stop has been added or changed yet." },
  { subject: "route", label: "Routes", empty: "No route has been added or changed yet." },
  { subject: "suggestion", label: "Suggestions", empty: "No suggestion has been reviewed yet." },
  { subject: "user", label: "Roles", empty: "No role has been changed yet." },
];

/** The whole record of changes, with one kind at a time if wanted. */
export function AllChanges() {
  const [shown, setShown] = useState(filters[0]!);
  return (
    <div className="space-y-6">
      <div role="group" aria-label="Show changes of" className="flex flex-wrap gap-2">
        {filters.map((filter) => (
          <button
            key={filter.label}
            type="button"
            aria-pressed={filter === shown}
            onClick={() => setShown(filter)}
            className="min-h-11 cursor-pointer rounded-xl border border-border bg-surface px-4 text-sm font-medium text-text hover:bg-lilac aria-pressed:border-primary aria-pressed:bg-lilac aria-pressed:text-primary"
          >
            {filter.label}
          </button>
        ))}
      </div>
      <section aria-labelledby="change-list" className="space-y-4">
        <h2 id="change-list" className="section-title">
          {shown.label}
        </h2>
        <ChangeList key={shown.label} subject={shown.subject} empty={shown.empty} />
      </section>
    </div>
  );
}
