import type { Metadata } from "next";
import { AccountDetails } from "@/components/account/AccountDetails";

export const metadata: Metadata = { title: "Your account" };

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="page-title">Your account</h1>
      <AccountDetails />
    </div>
  );
}
