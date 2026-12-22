import { serverText, titleFrom } from "@/i18n/server";
import { ResetPassword } from "@/components/account/ResetPassword";

export const generateMetadata = titleFrom((text) => text.reset.pageTitle);

export default async function ResetPasswordPage() {
  const text = await serverText();
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="page-title">{text.reset.pageTitle}</h1>
      <ResetPassword />
    </div>
  );
}
