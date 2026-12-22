"use client";

import { useText } from "@/i18n/navigation";
import type { VerificationStatus } from "@/lib/api";
import { Notice } from "./Notice";

/** Warns about the least trusted stop or route on the page. */
export function TrustNotice({ statuses }: { statuses: VerificationStatus[] }) {
  const { trust } = useText();
  const warning = statuses.includes("demo")
    ? trust.demo
    : statuses.includes("unverified") || statuses.includes("community")
      ? trust.unverified
      : null;
  if (!warning) return null;
  return (
    <Notice kind="warning">
      <strong>{warning.lead}</strong> {warning.text}
    </Notice>
  );
}
