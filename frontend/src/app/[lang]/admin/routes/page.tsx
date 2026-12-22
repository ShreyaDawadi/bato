import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/AdminPage";
import { AdminRouteList } from "@/components/admin/AdminRouteList";

export const metadata: Metadata = { title: "Manage routes", robots: { index: false } };

export default function AdminRoutesPage() {
  return (
    <AdminPage section="/admin/routes" title="Manage routes">
      <AdminRouteList />
    </AdminPage>
  );
}
