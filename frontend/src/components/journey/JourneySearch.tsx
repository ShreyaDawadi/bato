"use client";

import { useRouter } from "@/i18n/navigation";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import type { Stop } from "@/lib/api";
import { journeyPath } from "./JourneyLink";
import { NearbyStops } from "./NearbyStops";
import { StopPicker, type StopChoice } from "./StopPicker";

type Errors = { from?: string; to?: string };

const toField = (stop?: Stop): StopChoice => ({ text: stop?.name ?? "", item: stop ?? null });

/** Start and destination. Sends you to /journeys, so a search can be shared as a link. */
export function JourneySearch({ initialFrom, initialTo }: { initialFrom?: Stop; initialTo?: Stop }) {
  const router = useRouter();
  const id = useId();
  const [from, setFrom] = useState(toField(initialFrom));
  const [to, setTo] = useState(toField(initialTo));
  const [errors, setErrors] = useState<Errors>({});

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (!from.item) found.from = "Choose a start stop from the list.";
    if (!to.item) found.to = "Choose a destination from the list.";
    if (from.item && from.item.id === to.item?.id) found.to = "Choose a destination other than the start.";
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
      aria-label="Journey search"
      noValidate
      onSubmit={handleSubmit}
      className="space-y-4 card"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <StopPicker
          id={`${id}-from`}
          label="From"
          field={from}
          error={errors.from}
          onChange={(field) => {
            setFrom(field);
            setErrors({ ...errors, from: undefined });
          }}
        />
        <StopPicker
          id={`${id}-to`}
          label="To"
          field={to}
          error={errors.to}
          onChange={(field) => {
            setTo(field);
            setErrors({ ...errors, to: undefined });
          }}
        />
      </div>
      <NearbyStops
        onChoose={(stop) => {
          setFrom(toField(stop));
          setErrors({ ...errors, from: undefined });
          document.getElementById(`${id}-to`)?.focus();
        }}
      />
      <div className="flex flex-col gap-3 sm:flex-row-reverse">
        <Button type="submit" className="sm:flex-1">
          Find journeys
        </Button>
        <Button
          variant="quiet"
          onClick={() => {
            setFrom(to);
            setTo(from);
            setErrors({});
          }}
        >
          <span aria-hidden>⇄</span> Swap stops
        </Button>
      </div>
    </form>
  );
}
