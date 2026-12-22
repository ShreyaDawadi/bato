"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { ApiError, fetchCurrentUser, resendVerificationEmail, type User } from "@/lib/api";
import { useText } from "@/i18n/navigation";
import { useSession } from "./SessionProvider";

/** Asks a logged-in user to open the link we sent, and sends another one. */
export function ConfirmEmail({ user }: { user: User }) {
  const { setUser } = useSession();
  const { confirm } = useText().account;
  const [result, setResult] = useState<"sent" | "limit" | "failed">();
  const busy = useRef(false);

  // The link is often opened in another tab, so look again when they come back.
  useEffect(() => {
    const lookAgain = () => {
      fetchCurrentUser()
        .then(setUser)
        .catch(() => {}); // the notice simply stays
    };
    window.addEventListener("focus", lookAgain);
    return () => window.removeEventListener("focus", lookAgain);
  }, [setUser]);

  async function send() {
    if (busy.current) return;
    busy.current = true;
    setResult(undefined);
    try {
      await resendVerificationEmail();
      setResult("sent");
    } catch (error) {
      setResult(error instanceof ApiError && error.code === "RATE_LIMITED" ? "limit" : "failed");
    } finally {
      busy.current = false;
    }
  }

  return (
    <div className="space-y-3">
      <Notice kind="info">
        <strong>{confirm.lead}</strong> {confirm.sentTo} <span className="break-words">{user.email}</span>.{" "}
        {confirm.text}
      </Notice>
      <Button variant="quiet" onClick={send}>
        {confirm.again}
      </Button>
      <div role="status">{result === "sent" && <Notice kind="info">{confirm.sent}</Notice>}</div>
      {result === "limit" && <Notice kind="error">{confirm.limit}</Notice>}
      {result === "failed" && <Notice kind="error">{confirm.failed}</Notice>}
    </div>
  );
}
