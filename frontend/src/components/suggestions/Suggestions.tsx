"use client";

import { Link, useText } from "@/i18n/navigation";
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
  const { common } = useText();
  return (
    <p role="status" className="text-muted">
      {common.loading}
    </p>
  );
}

/** The form and the user's own suggestions, or a request to log in. */
export function Suggestions() {
  const { user } = useSession();
  const text = useText();
  const params = useSearchParams();
  if (user === undefined) return <SuggestionsLoading />;

  const query = params.toString();
  if (user === null) {
    const next = new URLSearchParams({ next: `/suggestions${query && `?${query}`}` });
    const link = "link";
    return (
      <Notice kind="info">
        {text.suggestions.needAccount}{" "}
        <Link href={`/login?${next}`} className={link}>
          {text.account.logIn}
        </Link>{" "}
        {text.common.or}{" "}
        <Link href={`/register?${next}`} className={link}>
          {text.account.createAccount}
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
  const text = useText();
  const words = text.suggestions;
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
          {words.yours}
        </h2>
        {list.kind === "loading" && <SuggestionsLoading />}
        {list.kind === "error" && (
          <>
            <Notice kind="error">{words.failed}</Notice>
            <Button variant="quiet" onClick={() => setVersion(version + 1)}>
              {text.common.tryAgain}
            </Button>
          </>
        )}
        {list.kind === "loaded" && list.total === 0 && (
          <p className="text-muted">{words.none}</p>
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
            {moreFailed && <Notice kind="error">{words.moreFailed}</Notice>}
            <Button variant="quiet" onClick={() => showMore(list.suggestions)}>
              {text.common.showMore}
            </Button>
          </>
        )}
      </section>
    </div>
  );
}
