import { serverText, titleFrom } from "@/i18n/server";
import { VerifyEmail } from "@/components/account/VerifyEmail";

export const generateMetadata = titleFrom((text) => text.verify.pageTitle);

export default async function VerifyEmailPage() {
  const text = await serverText();
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="page-title">{text.verify.pageTitle}</h1>
      <VerifyEmail />
    </div>
  );
}
