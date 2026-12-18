import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountForm } from "@/components/account/AccountForm";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="font-heading text-3xl font-bold tracking-tight text-text">Log in</h1>
      {/* The form reads ?next= from the URL, which is unknown when this page is built. */}
      <Suspense>
        <AccountForm mode="login" />
      </Suspense>
    </div>
  );
}
