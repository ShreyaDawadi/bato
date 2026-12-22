import { serverText, titleFrom } from "@/i18n/server";
import { Suspense } from "react";
import { JourneyResults, ResultsLoading } from "@/components/journey/JourneyResults";

export const generateMetadata = titleFrom((text) => text.results.pageTitle);

export default async function JourneysPage() {
  const text = await serverText();
  return (
    <div className="space-y-6">
      <h1 className="page-title">{text.results.pageTitle}</h1>
      {/* The stops are in the URL, which is unknown when this page is built ahead of time. */}
      <Suspense fallback={<ResultsLoading />}>
        <JourneyResults />
      </Suspense>
    </div>
  );
}
