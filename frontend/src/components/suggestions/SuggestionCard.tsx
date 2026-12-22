"use client";

import type { ReactNode } from "react";
import type { Suggestion } from "@/lib/api";
import { useText } from "@/i18n/navigation";
import { routeText } from "./suggestionTypes";

const styles: Record<Suggestion["status"], string> = {
  pending: "bg-warning/15",
  approved: "bg-lilac",
  rejected: "bg-border",
};

type Props = {
  suggestion: Suggestion;
  /** Shown to admins only. */
  senderName?: string;
  /** Extra content at the end, e.g. the review buttons. */
  children?: ReactNode;
};

export function SuggestionCard({ suggestion, senderName, children }: Props) {
  const about = suggestion.stop?.name ?? (suggestion.route && routeText(suggestion.route));
  const text = useText();
  const words = text.suggestions;
  const style = styles[suggestion.status];
  return (
    <article className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-text">
          {words.types[suggestion.type]}
          {about && <span className="font-normal text-muted">: {about}</span>}
        </h3>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium text-text ${style}`}>{words.statuses[suggestion.status]}</span>
      </div>
      <p className="mt-2 break-words whitespace-pre-line text-text">{suggestion.message}</p>
      {suggestion.reviewerNote && (
        <p className="mt-2 rounded-xl bg-background p-3 text-sm break-words whitespace-pre-line text-text">
          <strong>{words.reply}</strong> {suggestion.reviewerNote}
        </p>
      )}
      <p className="mt-2 text-sm break-words text-muted">
        {words.sent} {senderName && words.sentBy(senderName)}
        <time dateTime={suggestion.createdAt}>
          {new Intl.DateTimeFormat(text.locale, { dateStyle: "medium" }).format(new Date(suggestion.createdAt))}
        </time>
      </p>
      {children}
    </article>
  );
}
