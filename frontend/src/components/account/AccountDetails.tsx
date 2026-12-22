"use client";

import { Link } from "@/i18n/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { forgetOfflineData } from "@/components/layout/Offline";
import { logout } from "@/lib/api";
import { ConfirmEmail } from "./ConfirmEmail";
import { useSession } from "./SessionProvider";

export function AccountDetails() {
  const { user, setUser } = useSession();
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleLogout() {
    if (sending) return;
    setSending(true);
    setFailed(false);
    try {
      await logout();
      await forgetOfflineData(); // this device must not show the saved journeys any more
      setUser(null);
    } catch {
      // Still logged in, so say so instead of pretending it worked.
      setFailed(true);
    } finally {
      setSending(false);
    }
  }

  if (user === undefined) {
    return (
      <p role="status" className="text-muted">
        Loading your account…
      </p>
    );
  }
  if (user === null) {
    return (
      <Notice kind="info">
        You are not logged in.{" "}
        <Link href="/login" className="link">
          Log in
        </Link>{" "}
        or{" "}
        <Link href="/register" className="link">
          create an account
        </Link>
        .
      </Notice>
    );
  }
  return (
    <div className="space-y-5 card">
      {!user.emailVerified && <ConfirmEmail user={user} />}
      <dl className="space-y-4">
        <div>
          <dt className="text-sm text-muted">Name</dt>
          <dd className="font-semibold break-words text-text">{user.displayName}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Email</dt>
          <dd className="font-semibold break-words text-text">{user.email}</dd>
        </div>
      </dl>
      {user.role === "admin" && (
        <div>
          <Link href="/admin" className="inline-flex min-h-11 items-center link">
            Review suggestions
          </Link>
        </div>
      )}
      {failed && <Notice kind="error">You are still logged in. Logging out failed, so please try again.</Notice>}
      <Button variant="quiet" onClick={handleLogout}>
        {sending ? "Logging out…" : "Log out"}
      </Button>
    </div>
  );
}
