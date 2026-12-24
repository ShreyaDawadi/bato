"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { journeyPath } from "@/components/journey/JourneyLink";
import { RouteCard } from "@/components/routes/RouteCard";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { TextField } from "@/components/ui/TextField";
import { Link, useNames, useRouter, useText } from "@/i18n/navigation";
import { ApiError, askForJourney, type AskAnswer, type Stop } from "@/lib/api";
import { AskedStop } from "./AskedStop";

type Side = "from" | "to";
type Chosen = Record<Side, Stop | null>;

type State =
  | { kind: "idle" | "asking" }
  | { kind: "failed"; message: string }
  | { kind: "answered"; number: number; answer: AskAnswer; chosen: Chosen; sameStop: boolean };

/**
 * A question instead of two fields. When Bato is certain about both stops it opens
 * the journeys at once; otherwise it asks about the stop that is not clear. A
 * question about one stop ("which buses stop at Kalanki?") opens its routes, and one
 * about a route ("where does the Sajha bus go?") opens that route.
 */
export function AskBato() {
  const { ask, search, routes } = useText();
  const names = useNames();
  const router = useRouter();
  const id = useId();
  // Read when it is needed, because React does not report text that was typed
  // before this code arrived on a slow connection.
  const field = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>();
  const [state, setState] = useState<State>({ kind: "idle" });
  /** Only the answer to the last question counts. */
  const latest = useRef(0);

  const open = (from: Stop, to: Stop) => router.push(journeyPath(from.id, to.id));

  const routesAt = (stop: Stop) => `/routes?stop=${stop.id}`;

  function show(number: number, answer: AskAnswer, chosen: Chosen) {
    const { from, to } = chosen;
    const sameStop = from !== null && from.id === to?.id;
    if (from && to && !sameStop) open(from, to);
    setState({ kind: "answered", number, answer, chosen: sameStop ? { from, to: null } : chosen, sameStop });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (state.kind === "asking") return;
    const question = field.current?.value ?? "";
    if (!question.trim()) {
      setError(ask.empty);
      field.current?.focus();
      return;
    }
    const number = ++latest.current;
    setState({ kind: "asking" });
    try {
      const answer = await askForJourney(question);
      if (number !== latest.current) return;
      if (answer.about?.stop) router.push(routesAt(answer.about.stop));
      if (answer.routes.length === 1) router.push(`/routes/${answer.routes[0]!.id}`);
      if (!answer.from && !answer.to && !answer.about && answer.routes.length === 0) return setState({ kind: "failed", message: ask.nothing });
      show(number, answer, { from: answer.from?.stop ?? null, to: answer.to?.stop ?? null });
    } catch (problem) {
      if (number !== latest.current) return;
      const unavailable = problem instanceof ApiError && problem.code === "ASK_UNAVAILABLE";
      setState({ kind: "failed", message: unavailable ? ask.unavailable : ask.failed });
    }
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="space-y-4 card">
      <h2 id={`${id}-heading`} className="text-lg font-semibold text-text">
        {ask.heading}
      </h2>
      <form noValidate onSubmit={handleSubmit} className="space-y-3">
        <TextField
          id={`${id}-question`}
          label={ask.label}
          hint={ask.hint}
          error={error}
          placeholder={ask.placeholder}
          ref={field}
          maxLength={200}
          autoComplete="off"
          enterKeyHint="search"
          onChange={() => setError(undefined)}
        />
        <Button type="submit" className="w-full sm:w-auto">
          {state.kind === "asking" ? ask.asking : ask.button}
        </Button>
      </form>
      <p role="status" className="sr-only">
        {state.kind === "asking" && ask.asking}
        {state.kind === "answered" && ask.answer}
      </p>
      {state.kind === "failed" && <Notice kind="error">{state.message}</Notice>}
      {state.kind === "answered" && (
        <section aria-label={ask.answer} className="space-y-4 border-t border-border pt-4">
          {state.sameStop && <Notice kind="error">{ask.sameStop}</Notice>}
          {state.answer.routes.length > 1 && <p className="font-medium text-text">{ask.whichRoute}</p>}
          {state.answer.routes.length > 0 && (
            <ul className="space-y-3">
              {state.answer.routes.map((route) => (
                <li key={route.id}>
                  <RouteCard route={route} />
                </li>
              ))}
            </ul>
          )}
          {/* For someone who comes back from the routes. */}
          {state.answer.about?.stop && (
            <Link href={routesAt(state.answer.about.stop)} className="inline-flex min-h-11 items-center link">
              {routes.atStop(names.stop(state.answer.about.stop))}
            </Link>
          )}
          {state.answer.about && !state.answer.about.stop && (
            <AskedStop
              key={`${state.number}-about`}
              side="about"
              place={state.answer.about}
              chosen={null}
              onChoose={(stop) => stop && router.push(routesAt(stop))}
            />
          )}
          {!state.answer.about && state.answer.routes.length === 0 && (["from", "to"] as const).map((side) => (
            <AskedStop
              // A new question starts with empty fields.
              key={`${state.number}-${side}`}
              side={side}
              place={state.answer[side]}
              chosen={state.chosen[side]}
              onChoose={(stop) => show(state.number, state.answer, { ...state.chosen, [side]: stop })}
            />
          ))}
          {/* For someone who comes back from the journeys. */}
          {state.chosen.from && state.chosen.to && (
            <Button className="w-full sm:w-auto" onClick={() => open(state.chosen.from!, state.chosen.to!)}>
              {search.find}
            </Button>
          )}
        </section>
      )}
    </section>
  );
}
