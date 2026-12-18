import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/AdminPage";
import { StopList } from "@/components/admin/StopList";

export const metadata: Metadata = { title: "Manage stops", robots: { index: false } };

export default function StopsPage() {
  return (
    <AdminPage section="/admin/stops" title="Manage stops">
      <StopList />
    </AdminPage>
  );
}
