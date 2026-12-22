"use client";

import { Link } from "@/i18n/navigation";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { ApiError, resetPassword } from "@/lib/api";
import { newPasswordError, PasswordField } from "./PasswordField";
import { useSession } from "./SessionProvider";
import { INCOMPLETE_LINK, useLinkToken } from "./useLinkToken";

export function ResetPassword() {
  const token = useLinkToken();
  if (token === undefined) return null;
  if (token === null) return <Notice kind="error">{INCOMPLETE_LINK}</Notice>;
  return <Form key={token} token={token} />;
}

function explain(error: unknown): ReactNode {
  const code = error instanceof ApiError ? error.code : "";
  if (code === "LINK_INVALID") {
    return (
      <>
        This link does not work any more. Links work once, for 1 hour.{" "}
        <Link href="/forgot-password" className="link">
          Ask for a new one
        </Link>
        .
      </>
    );
  }
  if (code === "RATE_LIMITED") return "Too many attempts. Please wait 15 minutes and try again.";
  return "Something went wrong. Please try again.";
}

function Form({ token }: { token: string }) {
  const id = useId();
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
    const found = newPasswordError(password);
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
      setFailure(explain(problem));
    } finally {
      busy.current = false;
    }
  }

  if (done) {
    return (
      <div role="status">
        <Notice kind="info">
          <strong>Your password is changed.</strong> Every device was logged out.{" "}
          <Link href="/login" className="link">
            Log in with your new password
          </Link>
          .
        </Notice>
      </div>
    );
  }
  return (
    <form method="post" noValidate onSubmit={handleSubmit} className="space-y-5 card">
      {failure && <Notice kind="error">{failure}</Notice>}
      <PasswordField
        id={id}
        label="New password"
        isNew
        value={password}
        error={error}
        onChange={(event) => {
          setPassword(event.target.value);
          setError(undefined);
        }}
      />
      <Button type="submit" className="w-full">
        Save new password
      </Button>
    </form>
  );
}
