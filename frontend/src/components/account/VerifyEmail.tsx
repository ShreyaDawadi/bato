"use client";

import { Link } from "@/i18n/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { ApiError, fetchCurrentUser, verifyEmail } from "@/lib/api";
import { useSession } from "./SessionProvider";
import { INCOMPLETE_LINK, useLinkToken } from "./useLinkToken";

export function VerifyEmail() {
  const token = useLinkToken();
  if (token === undefined) return null;
  if (token === null) return <Notice kind="error">{INCOMPLETE_LINK}</Notice>;
  return <Confirm key={token} token={token} />;
}

/**
 * Waits for a click: some email programs open every link to check it, and
 * would use up the link before the person sees it.
 */
function Confirm({ token }: { token: string }) {
  const { user, setUser } = useSession();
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
          <strong>Thank you. Your email is confirmed.</strong> You can now{" "}
          <Link href="/suggestions" className="link">
            send suggestions
          </Link>
          .
        </Notice>
      </div>
    );
  }
  if (result === "invalid") {
    return (
      <Notice kind="error">
        This link does not work any more. Links work once, for 24 hours.{" "}
        {user?.emailVerified ? (
          "Your email is confirmed already, so there is nothing to do."
        ) : (
          <>
            You can ask for a new one on{" "}
            <Link href={user ? "/account" : "/login?next=/account"} className="link">
              your account page
            </Link>
            .
          </>
        )}
      </Notice>
    );
  }
  return (
    <div className="space-y-5 card">
      <p className="text-text">Press the button to confirm that this email address is yours.</p>
      {result === "failed" && <Notice kind="error">That did not work. Please try again.</Notice>}
      <Button onClick={confirm} className="w-full">
        Confirm my email
      </Button>
    </div>
  );
}
