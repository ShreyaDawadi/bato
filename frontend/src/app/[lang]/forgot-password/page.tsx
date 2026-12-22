import { serverText, titleFrom } from "@/i18n/server";
import { ForgotPassword } from "@/components/account/ForgotPassword";

export const generateMetadata = titleFrom((text) => text.forgot.pageTitle);

export default async function ForgotPasswordPage() {
  const text = await serverText();
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="page-title">{text.forgot.pageTitle}</h1>
      <ForgotPassword />
    </div>
  );
}
