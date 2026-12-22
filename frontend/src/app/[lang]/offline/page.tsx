import type { Metadata } from "next";
import { Link } from "@/i18n/navigation";

export const metadata: Metadata = { title: "Offline" };

/** Shown by the service worker (public/sw.js) for a page that is not on this device. */
export default function OfflinePage() {
  return (
    <div className="space-y-4">
      <h1 className="page-title">You are offline</h1>
      <p className="text-muted">
        This page is not on this device yet. Journeys you saved or opened before still work.
      </p>
      <Link href="/" className="link">
        Go to your journeys
      </Link>
    </div>
  );
}
