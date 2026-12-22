import { serverText, titleFrom } from "@/i18n/server";
import { Suspense } from "react";
import { AccountForm } from "@/components/account/AccountForm";

export const generateMetadata = titleFrom((text) => text.login.registerTitle);

export default async function RegisterPage() {
  const text = await serverText();
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="page-title">{text.login.registerTitle}</h1>
      {/* The form reads ?next= from the URL, which is unknown when this page is built. */}
      <Suspense>
        <AccountForm mode="register" />
      </Suspense>
    </div>
  );
}
