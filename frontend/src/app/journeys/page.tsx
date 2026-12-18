import type { Metadata } from "next";
import { Suspense } from "react";
import { JourneyResults, ResultsLoading } from "@/components/journey/JourneyResults";

export const metadata: Metadata = { title: "Journeys" };

export default function JourneysPage() {
  return (
    <div className="space-y-6">
      <h1 className="font-heading text-3xl font-bold tracking-tight text-text">Journeys</h1>
      {/* The stops are in the URL, which is unknown when this page is built ahead of time. */}
      <Suspense fallback={<ResultsLoading />}>
        <JourneyResults />
      </Suspense>
    </div>
  );
}
