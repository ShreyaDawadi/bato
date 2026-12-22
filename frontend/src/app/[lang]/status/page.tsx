import { serverText, titleFrom } from "@/i18n/server";
import { SystemStatus } from "@/components/system/SystemStatus";

export const generateMetadata = titleFrom((text) => text.status.pageTitle);

export default async function StatusPage() {
  const text = await serverText();
  return (
    <div className="space-y-6">
      <h1 className="page-title">{text.status.pageTitle}</h1>
      <SystemStatus />
    </div>
  );
}
