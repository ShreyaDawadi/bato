"use client";

import { Link } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ConfirmEmail } from "@/components/account/ConfirmEmail";
import { useSession } from "@/components/account/SessionProvider";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { fetchSuggestions, type Suggestion, type User } from "@/lib/api";
import { SuggestionCard } from "./SuggestionCard";
import { SuggestionForm } from "./SuggestionForm";
import { isSuggestionType } from "./suggestionTypes";

export function SuggestionsLoading() {
  return (
    <p role="status" className="text-muted">
      Loading…
    </p>
  );
}

/** The form and the user's own suggestions, or a request to log in. */
export function Suggestions() {
  const { user } = useSession();
  const params = useSearchParams();
  if (user === undefined) return <SuggestionsLoading />;

  const query = params.toString();
  if (user === null) {
    const next = new URLSearchParams({ next: `/suggestions${query && `?${query}`}` });
    const link = "link";
    return (
      <Notice kind="info">
        You need an account, so that you can see what happens to your suggestion.{" "}
        <Link href={`/login?${next}`} className={link}>
          Log in
        </Link>{" "}
        or{" "}
        <Link href={`/register?${next}`} className={link}>
          create an account
        </Link>
        .
      </Notice>
    );
  }
  const type = params.get("type");
  return (
    <OwnSuggestions
      key={`${user.id} ${query}`} // start again for another person or another link
      initialType={isSuggestionType(type) ? type : "missing_stop"}
      initialRouteId={params.get("route")}
      user={user}
    />
  );
}

type ListState = { kind: "loading" | "error" } | { kind: "loaded"; total: number; suggestions: Suggestion[] };

type OwnProps = { initialType: Suggestion["type"]; initialRouteId: string | null; user: User };

function OwnSuggestions({ user, ...initial }: OwnProps) {
  const [list, setList] = useState<ListState>({ kind: "loading" });
  // Changing this number loads the list again.
  const [version, setVersion] = useState(0);
  const [moreFailed, setMoreFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchSuggestions(0, controller.signal)
      .then((loaded) => setList({ kind: "loaded", ...loaded }))
      .catch(() => {
        if (!controller.signal.aborted) setList({ kind: "error" });
      });
    return () => controller.abort();
  }, [version]);

  async function showMore(shown: Suggestion[]) {
    setMoreFailed(false);
    try {
      const { total, suggestions } = await fetchSuggestions(shown.length);
      const known = new Set(shown.map((suggestion) => suggestion.id));
      setList({
        kind: "loaded",
        total,
        suggestions: [...shown, ...suggestions.filter((suggestion) => !known.has(suggestion.id))],
      });
    } catch {
      setMoreFailed(true);
    }
  }

  return (
    <div className="space-y-8">
      {user.emailVerified ? (
        <SuggestionForm {...initial} onSent={() => setVersion((current) => current + 1)} />
      ) : (
        <ConfirmEmail user={user} />
      )}

      <section aria-labelledby="own-suggestions" className="space-y-4">
        <h2 id="own-suggestions" className="section-title">
          Your suggestions
        </h2>
        {list.kind === "loading" && <SuggestionsLoading />}
        {list.kind === "error" && (
          <>
            <Notice kind="error">Your suggestions could not be loaded.</Notice>
            <Button variant="quiet" onClick={() => setVersion(version + 1)}>
              Try again
            </Button>
          </>
        )}
        {list.kind === "loaded" && list.total === 0 && (
          <p className="text-muted">You have not sent any suggestions yet.</p>
        )}
        {list.kind === "loaded" && (
          <ul className="space-y-4">
            {list.suggestions.map((suggestion) => (
              <li key={suggestion.id}>
                <SuggestionCard suggestion={suggestion} />
              </li>
            ))}
          </ul>
        )}
        {list.kind === "loaded" && list.suggestions.length < list.total && (
          <>
            {moreFailed && <Notice kind="error">More suggestions could not be loaded.</Notice>}
            <Button variant="quiet" onClick={() => showMore(list.suggestions)}>
              Show more
            </Button>
          </>
        )}
      </section>
    </div>
  );
}
