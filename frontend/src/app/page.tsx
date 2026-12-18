import { JourneySearch } from "@/components/journey/JourneySearch";
import { RecentSearches } from "@/components/journey/RecentSearches";
import { SavedJourneys } from "@/components/journey/SavedJourneys";
import { Notice } from "@/components/ui/Notice";

export default function HomePage() {
  return (
    <div className="space-y-8">
      <div className="max-w-xl space-y-3">
        <h1 className="font-heading text-3xl font-bold tracking-tight text-text sm:text-5xl">
          Your smarter way around Kathmandu.
        </h1>
        <p className="text-base leading-relaxed text-muted sm:text-lg">
          Choose two stops. Bato shows which bus to take, where to change and where to get off.
        </p>
      </div>

      <JourneySearch />
      <SavedJourneys />
      <RecentSearches />

      <Notice kind="info">
        <strong>Only invented demo stops exist so far.</strong> Try Demo Stop B to Demo Stop G, or type a
        Nepali name such as <span lang="ne" className="font-nepali">डेमो चोक</span>.
      </Notice>
    </div>
  );
}
