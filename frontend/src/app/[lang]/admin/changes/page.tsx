import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/AdminPage";
import { AllChanges } from "@/components/admin/AllChanges";

export const metadata: Metadata = { title: "Changes", robots: { index: false } };

export default function ChangesPage() {
  return (
    <AdminPage
      section="/admin/changes"
      title="Changes"
      intro="Who added or changed a stop or route, reviewed a suggestion or changed someone's role, latest first. Entries cannot be edited or removed here."
    >
      <AllChanges />
    </AdminPage>
  );
}
