import type { Metadata } from "next";
import { ReviewQueue } from "@/components/admin/ReviewQueue";

export const metadata: Metadata = { title: "Review suggestions", robots: { index: false } };

export default function AdminPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="font-heading text-3xl font-bold tracking-tight text-text">Review suggestions</h1>
        <p className="text-muted">
          A decision is final and does not change any stop or route. Corrections are still made separately.
        </p>
      </div>
      <ReviewQueue />
    </div>
  );
}
