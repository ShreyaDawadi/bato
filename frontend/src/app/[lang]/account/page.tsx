import { serverText, titleFrom } from "@/i18n/server";
import { AccountDetails } from "@/components/account/AccountDetails";
import { Places } from "@/components/places/Places";

export const generateMetadata = titleFrom((text) => text.account.pageTitle);

export default async function AccountPage() {
  const text = await serverText();
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="page-title">{text.account.pageTitle}</h1>
      <AccountDetails />
      <Places />
    </div>
  );
}
