import type { Metadata } from "next";
import { VerifyEmail } from "@/components/account/VerifyEmail";

export const metadata: Metadata = { title: "Confirm your email" };

export default function VerifyEmailPage() {
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="page-title">Confirm your email</h1>
      <VerifyEmail />
    </div>
  );
}
