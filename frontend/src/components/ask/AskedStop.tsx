"use client";

import { useEffect, useId, useRef, useState } from "react";
import { StopPicker, type StopChoice } from "@/components/journey/StopPicker";
import { Button } from "@/components/ui/Button";
import { StopName } from "@/components/ui/StopName";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { useNames, useText } from "@/i18n/navigation";
import type { AskedPlace, Stop } from "@/lib/api";

type Props = {
  /** "about" = the question is about the buses at this stop. */
  side: "from" | "to" | "about";
  /** Null when the question does not name this place. */
  place: AskedPlace | null;
  chosen: Stop | null;
  /** Null = undo the choice. */
  onChoose: (stop: Stop | null) => void;
};

/** One end of the journey, or the stop asked about: the stop Bato understood, or a question about it. */
export function AskedStop({ side, place, chosen, onChoose }: Props) {
  const { ask, search } = useText();
  const names = useNames();
  const id = useId();
  const [field, setField] = useState<StopChoice>({ text: "", item: null });
  // The pressed button disappears, so the keyboard continues from here.
  const box = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  useEffect(() => {
    if (pressed.current) box.current?.focus();
    pressed.current = false;
  }, [chosen]);
  const choose = (stop: Stop | null) => {
    pressed.current = true;
    onChoose(stop);
  };
  const label = { from: search.from, to: search.to, about: ask.stop }[side];

  if (chosen) {
    return (
      <div ref={box} tabIndex={-1} className="flex items-center justify-between gap-3">
        <p className="min-w-0 break-words text-text">
          <span className="block text-sm font-semibold text-muted">{label}</span>
          <StopName stop={chosen} />
        </p>
        <Button variant="quiet" aria-label={ask.change(label)} onClick={() => {
            setField({ text: "", item: null });
            choose(null);
          }}>
          {ask.changeShort}
        </Button>
      </div>
    );
  }

  const choices = place?.choices ?? [];
  const prompt =
    choices.length > 0
      ? ask.which(place!.heard)
      : place && !place.stop
        ? ask.unknown(place.heard)
        : side === "from"
          ? ask.chooseStart
          : ask.chooseDestination;

  return (
    <div ref={box} tabIndex={-1} role="group" aria-labelledby={`${id}-prompt`} className="space-y-3">
      <p id={`${id}-prompt`} className="font-medium break-words text-text">
        {prompt}
      </p>
      {choices.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {choices.map((stop) => (
            <li key={stop.id}>
              <button
                type="button"
                onClick={() => choose(stop)}
                className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-lilac"
              >
                <span className="min-w-0">
                  <span className="block font-medium text-text">
                    <StopName stop={stop} />
                  </span>
                  {stop.near && <span className="block text-sm text-muted">{ask.near(names.stop(stop.near))}</span>}
                </span>
                <VerificationBadge status={stop.verificationStatus} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <StopPicker
        id={`${id}-stop`}
        label={choices.length > 0 ? ask.other : label}
        field={field}
        onChange={(next) => {
          setField(next);
          if (next.item) choose(next.item);
        }}
      />
    </div>
  );
}
