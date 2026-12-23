import { AskBato } from "@/components/ask/AskBato";
import { JourneySearch } from "@/components/journey/JourneySearch";
import { RecentSearches } from "@/components/journey/RecentSearches";
import { SavedJourneys } from "@/components/journey/SavedJourneys";
import { Notice } from "@/components/ui/Notice";
import { serverText } from "@/i18n/server";

export default async function HomePage() {
  const text = await serverText();
  return (
    <div className="space-y-8">
      <div className="max-w-xl space-y-3">
        <h1 className="page-title sm:text-5xl">{text.home.heading}</h1>
        <p className="text-base leading-relaxed text-muted sm:text-lg">{text.home.intro}</p>
      </div>

      <AskBato />
      <JourneySearch />
      <SavedJourneys />
      <RecentSearches />

      <Notice kind="info">
        <strong>{text.home.limits.lead}</strong> {text.home.limits.text}
      </Notice>
    </div>
  );
}
