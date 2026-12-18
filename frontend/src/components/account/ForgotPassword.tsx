"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { TextField } from "@/components/ui/TextField";
import { ApiError, requestPasswordReset } from "@/lib/api";
import { EMAIL_ERROR, looksLikeEmail } from "./PasswordField";

export function ForgotPassword() {
  const id = useId();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [sentTo, setSentTo] = useState<string>();
  const busy = useRef(false);

  function showError() {
    setError(EMAIL_ERROR);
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
      else if (code === "RATE_LIMITED") setMessage("Too many requests. Please try again in an hour.");
      else setMessage("Something went wrong. Please try again.");
    } finally {
      busy.current = false;
    }
  }

  if (sentTo) {
    return (
      <div role="status">
        <Notice kind="info">
          <strong>Look in your inbox.</strong> If <span className="break-words">{sentTo}</span> has an account, we
          sent a link to it. The link works for 1 hour. If nothing arrives, look in your spam folder.
        </Notice>
      </div>
    );
  }
  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-5 card">
      <p className="text-muted">We send you a link to choose a new password.</p>
      {message && <Notice kind="error">{message}</Notice>}
      <TextField
        id={id}
        label="Email"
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
        Send the link
      </Button>
    </form>
  );
}
