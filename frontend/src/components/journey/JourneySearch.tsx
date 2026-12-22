"use client";

import { useNames, useRouter, useText } from "@/i18n/navigation";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import type { Stop } from "@/lib/api";
import { journeyPath } from "./JourneyLink";
import { PlaceButtons } from "@/components/places/PlaceButtons";
import { NearbyStops } from "./NearbyStops";
import { StopPicker, type StopChoice } from "./StopPicker";

type Errors = { from?: string; to?: string };


/** Start and destination. Sends you to /journeys, so a search can be shared as a link. */
export function JourneySearch({ initialFrom, initialTo }: { initialFrom?: Stop; initialTo?: Stop }) {
  const router = useRouter();
  const { search } = useText();
  const names = useNames();
  const toField = (stop?: Stop): StopChoice => ({ text: stop ? names.stop(stop) : "", item: stop ?? null });
  const id = useId();
  const [from, setFrom] = useState(toField(initialFrom));
  const [to, setTo] = useState(toField(initialTo));
  const [errors, setErrors] = useState<Errors>({});

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (!from.item) found.from = search.chooseStart;
    if (!to.item) found.to = search.chooseDestination;
    if (from.item && from.item.id === to.item?.id) found.to = search.sameStop;
    setErrors(found);
    if (found.from || found.to) {
      document.getElementById(`${id}-${found.from ? "from" : "to"}`)?.focus();
      return;
    }
    router.push(journeyPath(from.item!.id, to.item!.id));
  }

  return (
    <form
      role="search"
      aria-label={search.label}
      noValidate
      onSubmit={handleSubmit}
      className="space-y-4 card"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <StopPicker
          id={`${id}-from`}
          label={search.from}
          field={from}
          error={errors.from}
          onChange={(field) => {
            setFrom(field);
            setErrors({ ...errors, from: undefined });
          }}
        />
        <StopPicker
          id={`${id}-to`}
          label={search.to}
          field={to}
          error={errors.to}
          onChange={(field) => {
            setTo(field);
            setErrors({ ...errors, to: undefined });
          }}
        />
      </div>
      <PlaceButtons
        next={from.item ? "to" : "from"}
        onChoose={(stop, field) => {
          if (field === "from") {
            setFrom(toField(stop));
            setErrors({ ...errors, from: undefined });
          } else {
            setTo(toField(stop));
            setErrors({ ...errors, to: undefined });
          }
        }}
      />
      <NearbyStops
        onChoose={(stop) => {
          setFrom(toField(stop));
          setErrors({ ...errors, from: undefined });
          document.getElementById(`${id}-to`)?.focus();
        }}
      />
      <div className="flex flex-col gap-3 sm:flex-row-reverse">
        <Button type="submit" className="sm:flex-1">
          {search.find}
        </Button>
        <Button
          variant="quiet"
          onClick={() => {
            setFrom(to);
            setTo(from);
            setErrors({});
          }}
        >
          <span aria-hidden>⇄</span> {search.swap}
        </Button>
      </div>
    </form>
  );
}
