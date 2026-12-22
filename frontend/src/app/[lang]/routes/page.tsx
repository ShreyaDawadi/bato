import type { Metadata } from "next";
import { Suspense } from "react";
import { RouteList, RoutesLoading } from "@/components/routes/RouteList";

export const metadata: Metadata = { title: "Routes" };

export default function RoutesPage() {
  return (
    <div className="space-y-6">
      <h1 className="page-title">Routes</h1>
      {/* The filters are in the URL, which is unknown when this page is built ahead of time. */}
      <Suspense fallback={<RoutesLoading />}>
        <RouteList />
      </Suspense>
    </div>
  );
}
