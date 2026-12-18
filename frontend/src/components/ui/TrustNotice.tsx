import type { VerificationStatus } from "@/lib/api";
import { Notice } from "./Notice";

/** Warns about the least trusted stop or route on the page. */
export function TrustNotice({ statuses }: { statuses: VerificationStatus[] }) {
  if (statuses.includes("demo")) {
    return (
      <Notice kind="warning">
        <strong>Demonstration data.</strong> These stops and routes are invented. Do not use them to travel.
      </Notice>
    );
  }
  if (statuses.includes("unverified") || statuses.includes("community")) {
    return (
      <Notice kind="warning">
        <strong>Not fully verified.</strong> Ask the driver or conductor before you get on.
      </Notice>
    );
  }
  return null;
}
