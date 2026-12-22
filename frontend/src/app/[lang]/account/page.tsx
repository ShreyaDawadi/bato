import { AccountDetails } from "@/components/account/AccountDetails";
import { AccountSecurity, DeleteAccount } from "@/components/account/AccountSecurity";
import { Activity } from "@/components/account/Activity";
import { PreferencesForm } from "@/components/account/PreferencesForm";
import { Places } from "@/components/places/Places";
import { serverText, titleFrom } from "@/i18n/server";

export const generateMetadata = titleFrom((text) => text.account.pageTitle);

/** The user's own page: the account, preferences, places, links to the rest, and security. */
export default async function AccountPage() {
  const text = await serverText();
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="page-title">{text.account.pageTitle}</h1>
      <AccountDetails />
      <PreferencesForm />
      <Places />
      <Activity />
      <AccountSecurity />
      <DeleteAccount />
    </div>
  );
}
