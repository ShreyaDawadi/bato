"use client";

import { useText } from "@/i18n/navigation";
import type { VerificationStatus } from "@/lib/api";

const styles: Record<VerificationStatus, string> = {
  demo: "bg-accent/20",
  unverified: "bg-warning/15",
  community: "bg-warning/15",
  verified: "bg-lilac",
};

/** Says how far a stop or route can be trusted. Always text, never color alone. */
export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const { trust } = useText();
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium text-text ${styles[status]}`}>
      {trust.badges[status]}
    </span>
  );
}
