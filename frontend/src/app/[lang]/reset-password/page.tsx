import type { Metadata } from "next";
import { ResetPassword } from "@/components/account/ResetPassword";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="page-title">Choose a new password</h1>
      <ResetPassword />
    </div>
  );
}
