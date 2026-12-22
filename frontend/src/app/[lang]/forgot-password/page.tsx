import type { Metadata } from "next";
import { ForgotPassword } from "@/components/account/ForgotPassword";

export const metadata: Metadata = { title: "Forgot your password?" };

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="page-title">Forgot your password?</h1>
      <ForgotPassword />
    </div>
  );
}
