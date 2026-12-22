"use client";

import { ChangeList } from "./ChangeList";

/** The record of one stop or route, below its form. `version` changes after each save, which loads it again. */
export function ChangeHistory({ subject, id, version }: { subject: "stop" | "route"; id: string; version: string }) {
  return (
    <section aria-labelledby="change-history" className="space-y-4 border-t border-border pt-6">
      <h2 id="change-history" className="section-title">
        History
      </h2>
      <ChangeList
        key={version}
        subject={subject}
        subjectId={id}
        empty={`No admin has changed this ${subject} yet. Imported ${subject}s have no history until their first change.`}
      />
    </section>
  );
}
