import type { Metadata } from "next";
import { Suspense } from "react";
import { Suggestions, SuggestionsLoading } from "@/components/suggestions/Suggestions";

export const metadata: Metadata = { title: "Suggest a correction" };

export default function SuggestionsPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="font-heading text-3xl font-bold tracking-tight text-text">Suggest a correction</h1>
        <p className="text-muted">
          Tell us about a missing or wrong stop or route. Someone checks every suggestion before anything changes.
        </p>
      </div>
      <Suspense fallback={<SuggestionsLoading />}>
        <Suggestions />
      </Suspense>
    </div>
  );
}
