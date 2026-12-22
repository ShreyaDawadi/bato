import { Link } from "@/i18n/navigation";
import { Fragment, type ReactNode } from "react";
import { StopName } from "@/components/ui/StopName";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import type { Journey, JourneyLeg, JourneyStop } from "@/lib/api";
import { distanceText } from "@/lib/distance";
import { JourneyMap } from "./JourneyMap";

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
            className="-my-2.5 inline-block py-2.5 link"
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
            <summary className="cursor-pointer rounded py-3 font-medium">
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
          className="-mb-2 inline-flex min-h-11 items-center rounded text-sm text-muted underline hover:text-primary"
        >
          Report a mistake
          <span className="sr-only"> on {leg.routeName}</span>
        </Link>
      </div>
    </Row>
  );
}

function WalkRow({ meters }: { meters: number }) {
  return (
    <Row marker={<span className="h-full border-l-4 border-dotted border-muted" />}>
      <p className="my-3 text-sm text-text">
        Walk {distanceText(meters)} <span className="text-muted">in a straight line</span>
      </p>
    </Row>
  );
}

const END = "border-primary";
const CHANGE = "border-accent";

export function JourneyCard({ journey, from, to }: { journey: Journey; from: JourneyStop; to: JourneyStop }) {
  const { legs, walkToEndMeters } = journey;
  const walking = legs.reduce((sum, leg) => sum + leg.walkMeters, walkToEndMeters);
  const lastStop = legs.at(-1)?.stops.at(-1);
  const title =
    legs.length === 0
      ? "Walk"
      : journey.transfers === 0
        ? "Direct"
        : `${journey.transfers} ${journey.transfers === 1 ? "change" : "changes"}`;
  const details = [legs.length > 0 && stopsText(journey.stopCount), walking > 0 && `${distanceText(walking)} on foot`];
  return (
    <article className="card">
      <h3 className="mb-4 flex flex-wrap items-baseline gap-x-3 font-heading text-lg font-semibold text-text">
        {title}
        <span className="font-sans text-sm font-normal text-muted">{details.filter(Boolean).join(" · ")}</span>
      </h3>
      <ol>
        {(legs.length === 0 || legs[0]!.walkMeters > 0) && <StopRow action="Start at" stop={from} color={END} />}
        {legs.map((leg, index) => {
          const walk = leg.walkMeters > 0;
          return (
            <Fragment key={leg.routeId}>
              {walk && index > 0 && (
                <StopRow action="Get off at" stop={legs[index - 1]!.stops.at(-1)!} color={CHANGE} />
              )}
              {walk && <WalkRow meters={leg.walkMeters} />}
              <StopRow
                action={index === 0 ? "Get on at" : walk ? "Get on the next bus at" : "Change buses at"}
                stop={leg.stops[0]!}
                color={index === 0 ? END : CHANGE}
              />
              <RideRow leg={leg} />
            </Fragment>
          );
        })}
        {lastStop && <StopRow action="Get off at" stop={lastStop} color={END} />}
        {walkToEndMeters > 0 && (
          <>
            <WalkRow meters={walkToEndMeters} />
            <StopRow action="Arrive at" stop={to} color={END} />
          </>
        )}
      </ol>
      <JourneyMap journey={journey} from={from} to={to} />
    </article>
  );
}
