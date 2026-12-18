import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/AdminPage";
import { NewStop } from "@/components/admin/NewStop";

export const metadata: Metadata = { title: "Add a stop", robots: { index: false } };

export default function NewStopPage() {
  return (
    <AdminPage
      section="/admin/stops"
      title="Add a stop"
      intro="One stop is one place. If buses stop on both sides of a road, add two stops."
    >
      <NewStop />
    </AdminPage>
  );
}
