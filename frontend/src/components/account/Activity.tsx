"use client";

import { useSession } from "@/components/account/SessionProvider";
import { Link, useText } from "@/i18n/navigation";

/** Links to what the user keeps elsewhere on Bato. Nothing for guests. */
export function Activity() {
  const { user } = useSession();
  const { activity } = useText();
  if (!user) return null;
  return (
    <section aria-labelledby="activity" className="space-y-2 card">
      <h2 id="activity" className="section-title">
        {activity.heading}
      </h2>
      <ul>
        {[
          { href: "/", label: activity.savedJourneys },
          { href: "/suggestions", label: activity.suggestions },
        ].map(({ href, label }) => (
          <li key={href}>
            <Link href={href} className="inline-flex min-h-11 items-center link">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
