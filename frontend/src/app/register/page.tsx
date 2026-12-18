import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountForm } from "@/components/account/AccountForm";

export const metadata: Metadata = { title: "Create an account" };

export default function RegisterPage() {
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="font-heading text-3xl font-bold tracking-tight text-text">Create an account</h1>
      {/* The form reads ?next= from the URL, which is unknown when this page is built. */}
      <Suspense>
        <AccountForm mode="register" />
      </Suspense>
    </div>
  );
}
