import type { ReactNode } from "react";
import type { Suggestion } from "@/lib/api";
import { routeText, typeLabels } from "./suggestionTypes";

const statuses: Record<Suggestion["status"], { label: string; style: string }> = {
  pending: { label: "Waiting for review", style: "bg-warning/15" },
  approved: { label: "Accepted", style: "bg-lilac" },
  rejected: { label: "Not accepted", style: "bg-border" },
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });

type Props = {
  suggestion: Suggestion;
  /** Shown to admins only. */
  senderName?: string;
  /** Extra content at the end, e.g. the review buttons. */
  children?: ReactNode;
};

export function SuggestionCard({ suggestion, senderName, children }: Props) {
  const about = suggestion.stop?.name ?? (suggestion.route && routeText(suggestion.route));
  const { label, style } = statuses[suggestion.status];
  return (
    <article className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-text">
          {typeLabels[suggestion.type]}
          {about && <span className="font-normal text-muted">: {about}</span>}
        </h3>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium text-text ${style}`}>{label}</span>
      </div>
      <p className="mt-2 break-words whitespace-pre-line text-text">{suggestion.message}</p>
      {suggestion.reviewerNote && (
        <p className="mt-2 rounded-xl bg-background p-3 text-sm break-words whitespace-pre-line text-text">
          <strong>Reply:</strong> {suggestion.reviewerNote}
        </p>
      )}
      <p className="mt-2 text-sm break-words text-muted">
        Sent {senderName && `by ${senderName} on `}
        <time dateTime={suggestion.createdAt}>{dateFormat.format(new Date(suggestion.createdAt))}</time>
      </p>
      {children}
    </article>
  );
}
