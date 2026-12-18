import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/AdminPage";
import { ReviewQueue } from "@/components/admin/ReviewQueue";

export const metadata: Metadata = { title: "Review suggestions", robots: { index: false } };

export default function ReviewPage() {
  return (
    <AdminPage
      section="/admin"
      title="Review suggestions"
      intro="A decision is final and does not change any stop or route. Corrections are made separately."
    >
      <ReviewQueue />
    </AdminPage>
  );
}
