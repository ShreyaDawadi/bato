import type { Metadata } from "next";
import { AccountForm } from "@/components/account/AccountForm";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="font-heading text-3xl font-bold tracking-tight text-text">Log in</h1>
      <AccountForm mode="login" />
    </div>
  );
}
