"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useSession } from "@/components/account/SessionProvider";
import { StopPicker, type StopChoice } from "@/components/journey/StopPicker";
import { Button } from "@/components/ui/Button";
import { controlStyle, Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { StopName } from "@/components/ui/StopName";
import { TextField } from "@/components/ui/TextField";
import { useText } from "@/i18n/navigation";
import type { Text } from "@/i18n/text";
import { ApiError, fetchPlaces, removePlace, savePlace, type Place, type PlaceKind } from "@/lib/api";
import { placeName } from "./placeName";

// The same limit as the API, which checks it again.
const NAME_MAX = 40;
const KINDS: PlaceKind[] = ["home", "work", "other"];

/** The places of the logged-in user on the account page. Nothing for guests. */
export function Places() {
  const { user } = useSession();
  return user ? <PlaceList key={user.id} /> : null;
}

type ListState = { kind: "loading" | "error" } | { kind: "loaded"; places: Place[] };

function PlaceList() {
  const text = useText();
  const words = text.places;
  const [list, setList] = useState<ListState>({ kind: "loading" });
  // Changing this number loads the list again.
  const [attempt, setAttempt] = useState(0);
  const [removeFailed, setRemoveFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchPlaces(controller.signal)
      .then((places) => setList({ kind: "loaded", places }))
      .catch(() => {
        if (!controller.signal.aborted) setList({ kind: "error" });
      });
    return () => controller.abort();
  }, [attempt]);

  async function remove(place: Place) {
    setRemoveFailed(false);
    try {
      await removePlace(place.stop.id);
      heading.current?.focus(); // the button disappears
      setAttempt((current) => current + 1);
    } catch {
      setRemoveFailed(true);
    }
  }

  return (
    <section aria-labelledby="places" className="space-y-4 card">
      <div className="space-y-1">
        <h2 id="places" ref={heading} tabIndex={-1} className="section-title focus:outline-none">
          {words.heading}
        </h2>
        <p className="text-sm text-muted">{words.intro}</p>
      </div>
      {list.kind === "loading" && (
        <p role="status" className="text-muted">
          {text.common.loading}
        </p>
      )}
      {list.kind === "error" && (
        <>
          <Notice kind="error">{words.failed}</Notice>
          <Button variant="quiet" onClick={() => setAttempt(attempt + 1)}>
            {text.common.tryAgain}
          </Button>
        </>
      )}
      {removeFailed && <Notice kind="error">{words.removeFailed}</Notice>}
      {list.kind === "loaded" && list.places.length === 0 && <p className="text-muted">{words.none}</p>}
      {list.kind === "loaded" && list.places.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {list.places.map((place) => (
            <li key={place.stop.id} className="flex items-center gap-2 py-2 pr-2 pl-4">
              <div className="min-w-0 flex-1 break-words">
                <p className="font-semibold text-text">{placeName(text, place)}</p>
                <p className="text-sm text-muted">
                  <StopName stop={place.stop} />
                </p>
                {!place.isAvailable && <p className="text-sm text-muted">{words.unavailable}</p>}
              </div>
              <button
                type="button"
                aria-label={words.remove(placeName(text, place))}
                onClick={() => remove(place)}
                className="h-11 w-11 shrink-0 cursor-pointer rounded-lg text-lg text-primary hover:bg-lilac"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {list.kind === "loaded" && <AddPlace onSaved={() => setAttempt((current) => current + 1)} />}
    </section>
  );
}

type Errors = { stop?: string; name?: string };

function explain({ places }: Text, error: unknown): string {
  const code = error instanceof ApiError ? error.code : "";
  if (code === "TOO_MANY_PLACES") return places.tooMany;
  if (code === "STOP_NOT_FOUND") return places.stopGone;
  return places.saveFailed;
}

function AddPlace({ onSaved }: { onSaved: () => void }) {
  const id = useId();
  const text = useText();
  const words = text.places;
  const [kind, setKind] = useState<PlaceKind>("home");
  const [stop, setStop] = useState<StopChoice>({ text: "", item: null });
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<string>();
  const [saved, setSaved] = useState<string>();
  const [sending, setSending] = useState(false);
  // State only changes at the next render; this stops a very fast second click.
  const busy = useRef(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    setFailure(undefined);
    setSaved(undefined);
    const label = name.replace(/\s+/g, " ").trim();
    const found: Errors = {};
    if (!stop.item) found.stop = words.chooseStop;
    if (kind === "other" && label === "") found.name = words.enterName;
    else if (kind === "other" && [...label].length > NAME_MAX) found.name = words.nameTooLong(NAME_MAX);
    setErrors(found);
    const first = (["stop", "name"] as const).find((field) => found[field]);
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus();
      return;
    }
    busy.current = true;
    setSending(true);
    try {
      const place = await savePlace(stop.item!.id, kind === "other" ? { kind, label } : { kind });
      setSaved(words.saved(placeName(text, place)));
      setStop({ text: "", item: null });
      setName("");
      onSaved();
    } catch (error) {
      setFailure(explain(text, error));
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} aria-labelledby={`${id}-title`} className="space-y-4 border-t border-border pt-4">
      <h3 id={`${id}-title`} className="font-heading font-semibold text-text">
        {words.add}
      </h3>
      {failure && <Notice kind="error">{failure}</Notice>}
      <Field id={`${id}-kind`} label={words.kind}>
        <select
          id={`${id}-kind`}
          value={kind}
          onChange={(event) => {
            setKind(event.target.value as PlaceKind);
            setErrors({ ...errors, name: undefined });
          }}
          className={`h-12 ${controlStyle}`}
        >
          {KINDS.map((value) => (
            <option key={value} value={value}>
              {words.kinds[value]}
            </option>
          ))}
        </select>
      </Field>
      {kind === "other" && (
        <TextField
          id={`${id}-name`}
          label={words.name}
          hint={words.nameHint}
          error={errors.name}
          value={name}
          maxLength={NAME_MAX + 10}
          onChange={(event) => {
            setName(event.target.value);
            setErrors({ ...errors, name: undefined });
          }}
        />
      )}
      <StopPicker
        id={`${id}-stop`}
        label={words.stop}
        field={stop}
        error={errors.stop}
        onChange={(field) => {
          setStop(field);
          setErrors({ ...errors, stop: undefined });
        }}
      />
      <div>
        <Button type="submit" className="w-full sm:w-auto">
          {sending ? words.saving : words.save}
        </Button>
        <div role="status" className="not-empty:mt-4">
          {saved && <Notice kind="info">{saved}</Notice>}
        </div>
      </div>
    </form>
  );
}
