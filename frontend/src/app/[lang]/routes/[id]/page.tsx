import { serverText, titleFrom } from "@/i18n/server";
import { Link } from "@/i18n/navigation";
import { Suspense } from "react";
import { RouteLoading, RouteView } from "@/components/routes/RouteView";

export const generateMetadata = titleFrom((text) => text.route.pageTitle);

export default async function RoutePage() {
  const text = await serverText();
  return (
    <div className="space-y-4">
      <Link
        href="/routes"
        className="inline-flex min-h-11 items-center rounded text-sm text-muted underline hover:text-primary"
      >
        {text.route.allRoutes}
      </Link>
      {/* The route id is in the URL, which is unknown when this page is built ahead of time. */}
      <Suspense fallback={<RouteLoading />}>
        <RouteView />
      </Suspense>
    </div>
  );
}
