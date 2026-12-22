import { serverText, titleFrom } from "@/i18n/server";
import { Suspense } from "react";
import { RouteList, RoutesLoading } from "@/components/routes/RouteList";

export const generateMetadata = titleFrom((text) => text.routes.pageTitle);

export default async function RoutesPage() {
  const text = await serverText();
  return (
    <div className="space-y-6">
      <h1 className="page-title">{text.routes.pageTitle}</h1>
      {/* The filters are in the URL, which is unknown when this page is built ahead of time. */}
      <Suspense fallback={<RoutesLoading />}>
        <RouteList />
      </Suspense>
    </div>
  );
}
