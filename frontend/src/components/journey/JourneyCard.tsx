import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { StopName } from "@/components/ui/StopName";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import type { Journey, JourneyLeg, JourneyStop } from "@/lib/api";

const stopsText = (count: number) => `${count} ${count === 1 ? "stop" : "stops"}`;

/** One row of the timeline: a marker on the left, the text on the right. */
function Row({ marker, children }: { marker: ReactNode; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[1.25rem_1fr] gap-3">
      <span aria-hidden className="flex justify-center">
        {marker}
      </span>
      <div>{children}</div>
    </li>
  );
}

function StopRow({ action, stop, color }: { action: string; stop: JourneyStop; color: string }) {
  return (
    <Row marker={<span className={`mt-1 h-4 w-4 rounded-full border-4 bg-surface ${color}`} />}>
      <p className="text-sm text-muted">{action}</p>
      <p className="font-semibold text-text">
        <StopName stop={stop} />
      </p>
    </Row>
  );
}

function RideRow({ leg }: { leg: JourneyLeg }) {
  const between = leg.stops.slice(1, -1);
  const rideLength = stopsText(leg.stops.length - 1);
  return (
    <Row marker={<span className="h-full border-l-4 border-dotted border-secondary" />}>
      <div className="my-3 rounded-xl bg-background p-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link
            href={`/routes/${leg.routeId}`}
            className="rounded font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
          >
            {leg.routeName}
          </Link>
          {leg.routeCode && <span className="text-sm text-muted">{leg.routeCode}</span>}
          <VerificationBadge status={leg.verificationStatus} />
        </div>
        <p className="text-sm text-muted">
          {leg.vehicleType.nameEn} · Direction: {leg.directionLabel}
        </p>
        {between.length === 0 ? (
          <p className="mt-1 text-sm text-text">Ride {rideLength}</p>
        ) : (
          <details className="mt-1 text-sm text-text">
            <summary className="cursor-pointer rounded py-1 font-medium focus-visible:outline-2 focus-visible:outline-primary">
              Ride {rideLength}: show stops on the way
            </summary>
            <ol className="mt-1 list-disc space-y-1 pl-5">
              {between.map((stop, index) => (
                // A circular route can pass a stop twice, so the id alone is not unique.
                <li key={`${index}-${stop.id}`}>
                  <StopName stop={stop} />
                </li>
              ))}
            </ol>
          </details>
        )}
        <Link
          href={`/suggestions?type=wrong_route&route=${leg.routeId}`}
          className="mt-1 inline-block rounded py-1 text-sm text-muted underline hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
        >
          Report a mistake
          <span className="sr-only"> on {leg.routeName}</span>
        </Link>
      </div>
    </Row>
  );
}

export function JourneyCard({ journey }: { journey: Journey }) {
  const lastLeg = journey.legs[journey.legs.length - 1]!;
  return (
    <article className="rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-6">
      <h3 className="mb-4 flex flex-wrap items-baseline gap-x-3 font-heading text-lg font-semibold text-text">
        {journey.transfers === 0 ? "Direct" : `${journey.transfers} ${journey.transfers === 1 ? "change" : "changes"}`}
        <span className="font-sans text-sm font-normal text-muted">{stopsText(journey.stopCount)}</span>
      </h3>
      <ol>
        {journey.legs.map((leg, index) => (
          <Fragment key={leg.routeId}>
            <StopRow
              action={index === 0 ? "Get on at" : "Change buses at"}
              stop={leg.stops[0]!}
              color={index === 0 ? "border-primary" : "border-accent"}
            />
            <RideRow leg={leg} />
          </Fragment>
        ))}
        <StopRow action="Get off at" stop={lastLeg.stops[lastLeg.stops.length - 1]!} color="border-primary" />
      </ol>
    </article>
  );
}
