import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPage } from "@/components/admin/AdminPage";
import { RouteEditor } from "@/components/admin/RouteEditor";

export const metadata: Metadata = { title: "Edit route", robots: { index: false } };

export default function EditRoutePage() {
  return (
    <AdminPage section="/admin/routes" title="Edit route">
      {/* The route id is in the URL, which is unknown when this page is built ahead of time. */}
      <Suspense>
        <RouteEditor />
      </Suspense>
    </AdminPage>
  );
}
