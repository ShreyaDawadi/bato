"use client";

import { useId, useRef, useState } from "react";
import { useSession } from "@/components/account/SessionProvider";
import { controlStyle, Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { useText } from "@/i18n/navigation";
import { MAX_WALK_METERS, updatePreferences, type Preferences, type User } from "@/lib/api";

const WALKS = [0, 200, MAX_WALK_METERS];
const LANGUAGES = [
  { value: "en", name: "English" },
  { value: "ne", name: "नेपाली" },
] as const;

/** Saved as soon as a choice changes, like the colors in the footer. Nothing for guests. */
export function PreferencesForm() {
  const { user } = useSession();
  return user ? <Choices user={user} /> : null;
}

function Choices({ user }: { user: User }) {
  const id = useId();
  const text = useText();
  const words = text.preferences;
  const { setUser } = useSession();
  const [result, setResult] = useState<"saved" | "failed">();
  // Changes are sent one after the other, so the last choice wins.
  const queue = useRef(Promise.resolve());
  // A value set by other means (the API allows any) stays on the list.
  const walks = WALKS.includes(user.maxWalkMeters) ? WALKS : [...WALKS, user.maxWalkMeters].sort((a, b) => a - b);

  function change(preferences: Preferences) {
    setResult(undefined);
    queue.current = queue.current.then(async () => {
      try {
        setUser(await updatePreferences(preferences));
        setResult("saved");
      } catch {
        setResult("failed");
      }
    });
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="space-y-4 card">
      <h2 id={`${id}-heading`} className="section-title">
        {words.heading}
      </h2>
      <Field id={`${id}-language`} label={words.language} hint={words.languageHint}>
        <select
          id={`${id}-language`}
          aria-describedby={`${id}-language-hint`}
          value={user.language}
          onChange={(event) => change({ language: event.target.value as User["language"] })}
          className={`h-12 ${controlStyle}`}
        >
          {LANGUAGES.map(({ value, name }) => (
            <option key={value} value={value} lang={value}>
              {name}
            </option>
          ))}
        </select>
      </Field>
      <Field id={`${id}-walk`} label={words.walk} hint={words.walkHint}>
        <select
          id={`${id}-walk`}
          aria-describedby={`${id}-walk-hint`}
          value={user.maxWalkMeters}
          onChange={(event) => change({ maxWalkMeters: Number(event.target.value) })}
          className={`h-12 ${controlStyle}`}
        >
          {walks.map((meters) => (
            <option key={meters} value={meters}>
              {meters === 0 ? words.noWalking : words.upTo(text.distance(meters))}
            </option>
          ))}
        </select>
      </Field>
      <div role="status">{result === "saved" && <p className="text-sm text-muted">{words.saved}</p>}</div>
      {result === "failed" && <Notice kind="error">{words.failed}</Notice>}
    </section>
  );
}
