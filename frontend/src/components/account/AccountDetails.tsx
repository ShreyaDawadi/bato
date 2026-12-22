"use client";

import { Link, useText } from "@/i18n/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { forgetOfflineData } from "@/components/layout/Offline";
import { logout } from "@/lib/api";
import { ConfirmEmail } from "./ConfirmEmail";
import { useSession } from "./SessionProvider";

export function AccountDetails() {
  const { user, setUser } = useSession();
  const { account, common } = useText();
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
        {account.loading}
      </p>
    );
  }
  if (user === null) {
    return (
      <Notice kind="info">
        {account.notLoggedIn}{" "}
        <Link href="/login" className="link">
          {account.logIn}
        </Link>{" "}
        {common.or}{" "}
        <Link href="/register" className="link">
          {account.createAccount}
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
          <dt className="text-sm text-muted">{account.name}</dt>
          <dd className="font-semibold break-words text-text">{user.displayName}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{account.email}</dt>
          <dd className="font-semibold break-words text-text">{user.email}</dd>
        </div>
      </dl>
      {user.role === "admin" && (
        <div>
          <Link href="/admin" className="inline-flex min-h-11 items-center link">
            {account.reviewSuggestions}
          </Link>
        </div>
      )}
      {failed && <Notice kind="error">{account.logoutFailed}</Notice>}
      <Button variant="quiet" onClick={handleLogout}>
        {sending ? account.loggingOut : account.logOut}
      </Button>
    </div>
  );
}
