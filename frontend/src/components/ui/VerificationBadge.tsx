import type { VerificationStatus } from "@/lib/api";

const badges: Record<VerificationStatus, { label: string; style: string }> = {
  demo: { label: "Demo", style: "bg-accent/20" },
  unverified: { label: "Not verified", style: "bg-warning/15" },
  community: { label: "Reported by users", style: "bg-warning/15" },
  verified: { label: "Verified", style: "bg-lilac" },
};

/** Says how far a stop or route can be trusted. Always text, never color alone. */
export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const { label, style } = badges[status];
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium text-text ${style}`}>{label}</span>
  );
}
