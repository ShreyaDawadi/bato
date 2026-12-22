import { serverText, titleFrom } from "@/i18n/server";
import { Suspense } from "react";
import { Suggestions, SuggestionsLoading } from "@/components/suggestions/Suggestions";

export const generateMetadata = titleFrom((text) => text.suggestions.pageTitle);

export default async function SuggestionsPage() {
  const text = await serverText();
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="page-title">{text.suggestions.pageTitle}</h1>
        <p className="text-muted">
          {text.suggestions.intro}
        </p>
      </div>
      <Suspense fallback={<SuggestionsLoading />}>
        <Suggestions />
      </Suspense>
    </div>
  );
}
