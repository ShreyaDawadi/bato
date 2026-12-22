"use client";

import { Link } from "@/i18n/navigation";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { StopPicker, type StopChoice } from "@/components/journey/StopPicker";
import { Button } from "@/components/ui/Button";
import type { Choice } from "@/components/ui/Combobox";
import { controlStyle, describe, Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import {
  ApiError,
  fetchRoute,
  sendSuggestion,
  type RouteName,
  type SuggestionType,
} from "@/lib/api";
import { RoutePicker } from "./RoutePicker";
import { routeText, typeLabels } from "./suggestionTypes";

type Errors = { stop?: string; route?: string; message?: string };

// The same limits as the API, which checks them again.
const MESSAGE_MIN = 10;
const MESSAGE_MAX = 2000;
const MESSAGE_HINT = "English or Nepali. Say where it is and what is different.";

function explain(error: unknown): ReactNode {
  const code = error instanceof ApiError ? error.code : "";
  if (code === "LOGIN_REQUIRED") {
    return (
      <>
        Your login has ended. Copy your text, then{" "}
        <Link href="/login?next=/suggestions" className="font-semibold underline">
          log in again
        </Link>
        .
      </>
    );
  }
  if (code === "RATE_LIMITED") return "You can send 10 suggestions a day. Please come back tomorrow.";
  if (code === "EMAIL_NOT_VERIFIED") return "Please confirm your email address first. Your account page shows how.";
  if (code === "STOP_NOT_FOUND" || code === "ROUTE_NOT_FOUND") {
    return "That stop or route does not exist any more. Please choose another one.";
  }
  return "Your suggestion could not be sent. Please try again.";
}

type Props = {
  initialType: SuggestionType;
  /** A route to fill in, when someone follows "Report a mistake". */
  initialRouteId: string | null;
  onSent: () => void;
};

export function SuggestionForm({ initialType, initialRouteId, onSent }: Props) {
  const id = useId();
  const [type, setType] = useState(initialType);
  const [stop, setStop] = useState<StopChoice>({ text: "", item: null });
  const [route, setRoute] = useState<Choice<RouteName>>({ text: "", item: null });
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<ReactNode>(null);
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  // State only changes at the next render; this stops a very fast second click.
  const busy = useRef(false);

  useEffect(() => {
    if (!initialRouteId) return;
    const controller = new AbortController();
    fetchRoute(initialRouteId, controller.signal)
      .then((found) =>
        // Keep what someone typed while this was loading.
        setRoute((current) => (current.text === "" ? { text: routeText(found), item: found } : current)),
      )
      .catch(() => {}); // the route can still be chosen by hand
    return () => controller.abort();
  }, [initialRouteId]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    setFailure(null);
    setSent(false);

    const text = message.trim();
    const found: Errors = {};
    if (type === "wrong_stop" && !stop.item) found.stop = "Choose a stop from the list.";
    if (type === "wrong_route" && !route.item) found.route = "Choose a route from the list.";
    if (text.length < MESSAGE_MIN) found.message = `Write at least ${MESSAGE_MIN} characters.`;
    else if (text.length > MESSAGE_MAX) found.message = `Use at most ${MESSAGE_MAX} characters. You have ${text.length}.`;
    setErrors(found);
    const first = (["stop", "route", "message"] as const).find((name) => found[name]);
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus();
      return;
    }

    busy.current = true;
    setSending(true);
    try {
      await sendSuggestion({
        type,
        message: text,
        ...(type === "wrong_stop" && { stopId: stop.item!.id }),
        ...(type === "wrong_route" && { routeId: route.item!.id }),
      });
      onSent();
      setSent(true);
      setMessage("");
      setStop({ text: "", item: null });
      setRoute({ text: "", item: null });
    } catch (error) {
      setFailure(explain(error)); // the text stays, so nothing has to be typed again
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="space-y-5 card"
    >
      {failure && <Notice kind="error">{failure}</Notice>}

      <Field id={`${id}-type`} label="What is it about?">
        <select
          id={`${id}-type`}
          value={type}
          onChange={(event) => {
            setType(event.target.value as SuggestionType);
            setErrors({});
          }}
          className={`h-12 ${controlStyle}`}
        >
          {Object.entries(typeLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Field>

      {type === "wrong_stop" && (
        <StopPicker
          id={`${id}-stop`}
          label="Which stop?"
          field={stop}
          error={errors.stop}
          onChange={(field) => {
            setStop(field);
            setErrors({ ...errors, stop: undefined });
          }}
        />
      )}
      {type === "wrong_route" && (
        <RoutePicker
          id={`${id}-route`}
          label="Which route?"
          field={route}
          error={errors.route}
          onChange={(field) => {
            setRoute(field);
            setErrors({ ...errors, route: undefined });
          }}
        />
      )}

      <Field
        id={`${id}-message`}
        label="What should we know?"
        hint={MESSAGE_HINT}
        error={errors.message}
      >
        <textarea
          {...describe({ id: `${id}-message`, hint: MESSAGE_HINT, error: errors.message })}
          rows={5}
          value={message}
          onChange={(event) => {
            setMessage(event.target.value);
            setErrors({ ...errors, message: undefined });
          }}
          className={`py-3 ${controlStyle}`}
        />
      </Field>

      <div>
        <Button type="submit" className="w-full sm:w-auto">
          {sending ? "Sending…" : "Send suggestion"}
        </Button>
        <div role="status" className="not-empty:mt-4">
          {sent && <Notice kind="info">Thank you. Your suggestion is waiting for review.</Notice>}
        </div>
      </div>
    </form>
  );
}
