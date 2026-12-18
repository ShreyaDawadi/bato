"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { logout } from "@/lib/api";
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
        <Link href="/login" className="font-semibold text-primary underline">
          Log in
        </Link>{" "}
        or{" "}
        <Link href="/register" className="font-semibold text-primary underline">
          create an account
        </Link>
        .
      </Notice>
    );
  }
  return (
    <div className="space-y-5 rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-6">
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
        <p>
          <Link href="/admin" className="font-semibold text-primary underline">
            Review suggestions
          </Link>
        </p>
      )}
      {failed && <Notice kind="error">You are still logged in. Logging out failed, so please try again.</Notice>}
      <Button variant="quiet" onClick={handleLogout}>
        {sending ? "Logging out…" : "Log out"}
      </Button>
    </div>
  );
}
