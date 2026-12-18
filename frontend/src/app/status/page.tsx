import type { Metadata } from "next";
import { SystemStatus } from "@/components/system/SystemStatus";

export const metadata: Metadata = { title: "System status" };

export default function StatusPage() {
  return (
    <div className="space-y-6">
      <h1 className="font-heading text-3xl font-bold tracking-tight text-text">Status</h1>
      <SystemStatus />
    </div>
  );
}
