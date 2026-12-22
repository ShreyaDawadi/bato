"use client";

import { LinkedText } from "@/components/ui/LinkedText";
import { useText } from "@/i18n/navigation";
import type { Text } from "@/i18n/text";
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
import { routeText } from "./suggestionTypes";

type Errors = { stop?: string; route?: string; message?: string };

// The same limits as the API, which checks them again.
const MESSAGE_MIN = 10;
const MESSAGE_MAX = 2000;

function explain({ suggestions: { form } }: Text, error: unknown): ReactNode {
  const code = error instanceof ApiError ? error.code : "";
  if (code === "LOGIN_REQUIRED") {
    return <LinkedText parts={form.loginEnded} href="/login?next=/suggestions" className="font-semibold underline" />;
  }
  if (code === "RATE_LIMITED") return form.rateLimited;
  if (code === "EMAIL_NOT_VERIFIED") return form.notVerified;
  if (code === "STOP_NOT_FOUND" || code === "ROUTE_NOT_FOUND") return form.gone;
  return form.failed;
}

type Props = {
  initialType: SuggestionType;
  /** A route to fill in, when someone follows "Report a mistake". */
  initialRouteId: string | null;
  onSent: () => void;
};

export function SuggestionForm({ initialType, initialRouteId, onSent }: Props) {
  const id = useId();
  const text = useText();
  const { form, types } = text.suggestions;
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

    const trimmed = message.trim();
    const found: Errors = {};
    if (type === "wrong_stop" && !stop.item) found.stop = form.chooseStop;
    if (type === "wrong_route" && !route.item) found.route = form.chooseRoute;
    if (trimmed.length < MESSAGE_MIN) found.message = form.tooShort(MESSAGE_MIN);
    else if (trimmed.length > MESSAGE_MAX) found.message = form.tooLong(MESSAGE_MAX, trimmed.length);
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
        message: trimmed,
        ...(type === "wrong_stop" && { stopId: stop.item!.id }),
        ...(type === "wrong_route" && { routeId: route.item!.id }),
      });
      onSent();
      setSent(true);
      setMessage("");
      setStop({ text: "", item: null });
      setRoute({ text: "", item: null });
    } catch (error) {
      setFailure(explain(text, error)); // the text stays, so nothing has to be typed again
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

      <Field id={`${id}-type`} label={form.about}>
        <select
          id={`${id}-type`}
          value={type}
          onChange={(event) => {
            setType(event.target.value as SuggestionType);
            setErrors({});
          }}
          className={`h-12 ${controlStyle}`}
        >
          {Object.entries(types).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Field>

      {type === "wrong_stop" && (
        <StopPicker
          id={`${id}-stop`}
          label={form.whichStop}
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
          label={form.whichRoute}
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
        label={form.message}
        hint={form.hint}
        error={errors.message}
      >
        <textarea
          {...describe({ id: `${id}-message`, hint: form.hint, error: errors.message })}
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
          {sending ? form.sending : form.send}
        </Button>
        <div role="status" className="not-empty:mt-4">
          {sent && <Notice kind="info">{form.thanks}</Notice>}
        </div>
      </div>
    </form>
  );
}
