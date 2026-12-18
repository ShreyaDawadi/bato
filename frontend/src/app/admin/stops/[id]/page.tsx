import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPage } from "@/components/admin/AdminPage";
import { StopEditor } from "@/components/admin/StopEditor";

export const metadata: Metadata = { title: "Edit stop", robots: { index: false } };

export default function EditStopPage() {
  return (
    <AdminPage section="/admin/stops" title="Edit stop">
      {/* The stop id is in the URL, which is unknown when this page is built ahead of time. */}
      <Suspense>
        <StopEditor />
      </Suspense>
    </AdminPage>
  );
}
