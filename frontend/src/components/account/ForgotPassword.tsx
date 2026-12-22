"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { TextField } from "@/components/ui/TextField";
import { ApiError, requestPasswordReset } from "@/lib/api";
import { useText } from "@/i18n/navigation";
import { looksLikeEmail } from "./PasswordField";

export function ForgotPassword() {
  const id = useId();
  const text = useText();
  const words = text.forgot;
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [sentTo, setSentTo] = useState<string>();
  const busy = useRef(false);

  function showError() {
    setError(text.login.errors.email);
    document.getElementById(id)?.focus();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    setMessage(undefined);
    if (!looksLikeEmail(email)) return showError();
    busy.current = true;
    try {
      await requestPasswordReset(email);
      setSentTo(email.trim());
    } catch (failure) {
      const code = failure instanceof ApiError ? failure.code : "";
      if (code === "VALIDATION_ERROR") showError();
      else if (code === "RATE_LIMITED") setMessage(words.rateLimited);
      else setMessage(text.login.errors.failed);
    } finally {
      busy.current = false;
    }
  }

  if (sentTo) {
    const sent = words.sent(sentTo);
    return (
      <div role="status">
        <Notice kind="info">
          <strong>{words.sentLead}</strong> {sent.before} <span className="break-words">{sent.email}</span>{" "}
          {sent.after}
        </Notice>
      </div>
    );
  }
  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-5 card">
      <p className="text-muted">{words.intro}</p>
      {message && <Notice kind="error">{message}</Notice>}
      <TextField
        id={id}
        label={text.login.email}
        type="email"
        autoComplete="username"
        value={email}
        error={error}
        onChange={(event) => {
          setEmail(event.target.value);
          setError(undefined);
        }}
      />
      <Button type="submit" className="w-full">
        {words.send}
      </Button>
    </form>
  );
}
