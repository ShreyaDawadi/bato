"use client";

import { Link, useNames, useText } from "@/i18n/navigation";
import { Fragment, type ReactNode } from "react";
import { StopName } from "@/components/ui/StopName";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import type { Journey, JourneyLeg, JourneyStop } from "@/lib/api";
import { JourneyMap } from "./JourneyMap";
import { walkingMeters, type Why } from "./why";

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
  const text = useText();
  const names = useNames();
  const between = leg.stops.slice(1, -1);
  const rideLength = text.card.stops(leg.stops.length - 1);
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
          {names.vehicle(leg.vehicleType)} · {text.common.direction(leg.directionLabel)}
        </p>
        {between.length === 0 ? (
          <p className="mt-1 text-sm text-text">{text.card.ride(rideLength)}</p>
        ) : (
          <details className="mt-1 text-sm text-text">
            <summary className="cursor-pointer rounded py-3 font-medium">
              {text.card.rideShowStops(rideLength)}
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
          {text.common.reportMistake}
          <span className="sr-only">{text.card.reportOn(leg.routeName)}</span>
        </Link>
      </div>
    </Row>
  );
}

function WalkRow({ meters }: { meters: number }) {
  const text = useText();
  return (
    <Row marker={<span className="h-full border-l-4 border-dotted border-muted" />}>
      <p className="my-3 text-sm text-text">
        {text.card.walkDistance(text.distance(meters))} <span className="text-muted">{text.card.straightLine}</span>
      </p>
    </Row>
  );
}

const END = "border-primary";
const CHANGE = "border-accent";

function WhyHere({ why }: { why: Why }) {
  const text = useText();
  const { label, facts } =
    why.kind === "first"
      ? { label: text.why.first, facts: why.best.map((fact) => text.why.best[fact]) }
      : {
          label: text.why.compared,
          facts: [
            why.changes !== 0 && text.why.changes(Math.abs(why.changes), why.changes > 0),
            why.stops !== 0 && text.why.stops(Math.abs(why.stops), why.stops > 0),
            why.walking !== 0 && text.why.walking(text.distance(Math.abs(why.walking)), why.walking > 0),
          ].filter(Boolean),
        };
  return (
    <p className="-mt-2 mb-4 text-sm text-text">
      <span className="text-muted">{label}</span> {facts.join(" · ")}
    </p>
  );
}

type Props = { journey: Journey; from: JourneyStop; to: JourneyStop; why: Why | null };

export function JourneyCard({ journey, from, to, why }: Props) {
  const text = useText();
  const { card } = text;
  const { legs, walkToEndMeters } = journey;
  const walking = walkingMeters(journey);
  const lastStop = legs.at(-1)?.stops.at(-1);
  const title =
    legs.length === 0
      ? card.walk
      : journey.transfers === 0
        ? card.direct
        : card.changes(journey.transfers);
  const details = [legs.length > 0 && card.stops(journey.stopCount), walking > 0 && card.onFoot(text.distance(walking))];
  return (
    <article className="card">
      <h3 className="mb-4 flex flex-wrap items-baseline gap-x-3 font-heading text-lg font-semibold text-text">
        {title}
        <span className="font-sans text-sm font-normal text-muted">{details.filter(Boolean).join(" · ")}</span>
      </h3>
      {why && <WhyHere why={why} />}
      <ol>
        {(legs.length === 0 || legs[0]!.walkMeters > 0) && <StopRow action={card.startAt} stop={from} color={END} />}
        {legs.map((leg, index) => {
          const walk = leg.walkMeters > 0;
          return (
            <Fragment key={leg.routeId}>
              {walk && index > 0 && (
                <StopRow action={card.getOff} stop={legs[index - 1]!.stops.at(-1)!} color={CHANGE} />
              )}
              {walk && <WalkRow meters={leg.walkMeters} />}
              <StopRow
                action={index === 0 ? card.getOn : walk ? card.getOnNext : card.changeAt}
                stop={leg.stops[0]!}
                color={index === 0 ? END : CHANGE}
              />
              <RideRow leg={leg} />
            </Fragment>
          );
        })}
        {lastStop && <StopRow action={card.getOff} stop={lastStop} color={END} />}
        {walkToEndMeters > 0 && (
          <>
            <WalkRow meters={walkToEndMeters} />
            <StopRow action={card.arriveAt} stop={to} color={END} />
          </>
        )}
      </ol>
      <JourneyMap journey={journey} from={from} to={to} />
    </article>
  );
}
