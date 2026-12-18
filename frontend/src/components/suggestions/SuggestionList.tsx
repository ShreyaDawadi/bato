import type { Suggestion } from "@/lib/api";
import { routeText, typeLabels } from "./suggestionTypes";

const statuses: Record<Suggestion["status"], { label: string; style: string }> = {
  pending: { label: "Waiting for review", style: "bg-warning/15" },
  approved: { label: "Accepted", style: "bg-mint" },
  rejected: { label: "Not accepted", style: "bg-border" },
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });

export function SuggestionList({ suggestions }: { suggestions: Suggestion[] }) {
  return (
    <ul className="space-y-4">
      {suggestions.map((suggestion) => {
        const about = suggestion.stop?.name ?? (suggestion.route && routeText(suggestion.route));
        const { label, style } = statuses[suggestion.status];
        return (
          <li key={suggestion.id} className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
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
            <p className="mt-2 text-sm text-muted">
              Sent <time dateTime={suggestion.createdAt}>{dateFormat.format(new Date(suggestion.createdAt))}</time>
            </p>
          </li>
        );
      })}
    </ul>
  );
}
