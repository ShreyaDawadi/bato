import type { Metadata } from "next";
import { SystemStatus } from "@/components/system/SystemStatus";

export const metadata: Metadata = { title: "System status" };

export default function StatusPage() {
  return (
    <div className="space-y-6">
      <h1 className="page-title">System status</h1>
      <SystemStatus />
    </div>
  );
}
