"use client";

import { useText } from "@/i18n/navigation";
import { LinkedText } from "@/components/ui/LinkedText";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { ApiError, fetchCurrentUser, verifyEmail } from "@/lib/api";
import { useSession } from "./SessionProvider";
import { useLinkToken } from "./useLinkToken";

export function VerifyEmail() {
  const token = useLinkToken();
  const { verify } = useText();
  if (token === undefined) return null;
  if (token === null) return <Notice kind="error">{verify.incomplete}</Notice>;
  return <Confirm key={token} token={token} />;
}

/**
 * Waits for a click: some email programs open every link to check it, and
 * would use up the link before the person sees it.
 */
function Confirm({ token }: { token: string }) {
  const { user, setUser } = useSession();
  const { verify } = useText();
  const [result, setResult] = useState<"done" | "invalid" | "failed">();
  const busy = useRef(false);

  async function confirm() {
    if (busy.current) return;
    busy.current = true;
    setResult(undefined);
    try {
      await verifyEmail(token);
      setResult("done");
      // The account in this browser may be this one, another one or none.
      setUser(await fetchCurrentUser());
    } catch (error) {
      // After "done", only the second request can fail, and that changes nothing.
      setResult((current) =>
        current === "done" ? current : error instanceof ApiError && error.status === 400 ? "invalid" : "failed",
      );
    } finally {
      busy.current = false;
    }
  }

  if (result === "done") {
    return (
      <div role="status">
        <Notice kind="info">
          <strong>{verify.doneLead}</strong> <LinkedText parts={verify.done} href="/suggestions" />
        </Notice>
      </div>
    );
  }
  if (result === "invalid") {
    return (
      <Notice kind="error">
        {verify.invalid}{" "}
        {user?.emailVerified ? (
          verify.alreadyConfirmed
        ) : (
          <LinkedText parts={verify.askAgain} href={user ? "/account" : "/login?next=/account"} />
        )}
      </Notice>
    );
  }
  return (
    <div className="space-y-5 card">
      <p className="text-text">{verify.press}</p>
      {result === "failed" && <Notice kind="error">{verify.failed}</Notice>}
      <Button onClick={confirm} className="w-full">
        {verify.button}
      </Button>
    </div>
  );
}
