import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RouteLoading, RouteView } from "@/components/routes/RouteView";

export const metadata: Metadata = { title: "Route" };

export default function RoutePage() {
  return (
    <div className="space-y-4">
      <Link
        href="/routes"
        className="inline-flex min-h-11 items-center rounded text-sm text-muted underline hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
      >
        All routes
      </Link>
      {/* The route id is in the URL, which is unknown when this page is built ahead of time. */}
      <Suspense fallback={<RouteLoading />}>
        <RouteView />
      </Suspense>
    </div>
  );
}
