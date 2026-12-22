"use client";

import { useText } from "@/i18n/navigation";
import type { Text } from "@/i18n/text";
import { LinkedText } from "@/components/ui/LinkedText";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { ApiError, resetPassword } from "@/lib/api";
import { newPasswordError, PasswordField } from "./PasswordField";
import { useSession } from "./SessionProvider";
import { useLinkToken } from "./useLinkToken";

export function ResetPassword() {
  const token = useLinkToken();
  const { verify } = useText();
  if (token === undefined) return null;
  if (token === null) return <Notice kind="error">{verify.incomplete}</Notice>;
  return <Form key={token} token={token} />;
}

function explain(text: Text, error: unknown): ReactNode {
  const code = error instanceof ApiError ? error.code : "";
  if (code === "LINK_INVALID") {
    return <LinkedText parts={text.reset.invalid} href="/forgot-password" />;
  }
  if (code === "RATE_LIMITED") return text.login.errors.rateLimited;
  return text.login.errors.failed;
}

function Form({ token }: { token: string }) {
  const id = useId();
  const text = useText();
  const { setUser } = useSession();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<ReactNode>(null);
  const [done, setDone] = useState(false);
  const busy = useRef(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    setFailure(null);
    const found = newPasswordError(text, password);
    setError(found);
    if (found) {
      document.getElementById(id)?.focus();
      return;
    }
    busy.current = true;
    try {
      await resetPassword({ token, password });
      setPassword("");
      setUser(null); // every device is logged out, this one too
      setDone(true);
    } catch (problem) {
      setFailure(explain(text, problem));
    } finally {
      busy.current = false;
    }
  }

  if (done) {
    return (
      <div role="status">
        <Notice kind="info">
          <strong>{text.reset.doneLead}</strong> <LinkedText parts={text.reset.done} href="/login" />
        </Notice>
      </div>
    );
  }
  return (
    <form method="post" noValidate onSubmit={handleSubmit} className="space-y-5 card">
      {failure && <Notice kind="error">{failure}</Notice>}
      <PasswordField
        id={id}
        label={text.reset.newPassword}
        isNew
        value={password}
        error={error}
        onChange={(event) => {
          setPassword(event.target.value);
          setError(undefined);
        }}
      />
      <Button type="submit" className="w-full">
        {text.reset.save}
      </Button>
    </form>
  );
}
