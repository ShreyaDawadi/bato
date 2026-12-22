import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPage } from "@/components/admin/AdminPage";
import { NewRoute } from "@/components/admin/NewRoute";

export const metadata: Metadata = { title: "Add a route", robots: { index: false } };

export default function NewRoutePage() {
  return (
    <AdminPage
      section="/admin/routes"
      title="Add a route"
      intro="One route is one direction. Add the way back as its own route."
    >
      {/* ?return= is in the URL, which is unknown when this page is built ahead of time. */}
      <Suspense>
        <NewRoute />
      </Suspense>
    </AdminPage>
  );
}
