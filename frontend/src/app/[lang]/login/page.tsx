import { serverText, titleFrom } from "@/i18n/server";
import { Suspense } from "react";
import { AccountForm } from "@/components/account/AccountForm";

export const generateMetadata = titleFrom((text) => text.login.pageTitle);

export default async function LoginPage() {
  const text = await serverText();
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="page-title">{text.login.pageTitle}</h1>
      {/* The form reads ?next= from the URL, which is unknown when this page is built. */}
      <Suspense>
        <AccountForm mode="login" />
      </Suspense>
    </div>
  );
}
