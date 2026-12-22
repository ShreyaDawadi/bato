import { serverText, titleFrom } from "@/i18n/server";
import { Link } from "@/i18n/navigation";

export const generateMetadata = titleFrom((text) => text.offline.pageTitle);

/** Shown by the service worker (public/sw.js) for a page that is not on this device. */
export default async function OfflinePage() {
  const text = await serverText();
  return (
    <div className="space-y-4">
      <h1 className="page-title">{text.offline.heading}</h1>
      <p className="text-muted">
        {text.offline.text}
      </p>
      <Link href="/" className="link">
        {text.offline.back}
      </Link>
    </div>
  );
}
