"use client";

import { useNames, useText } from "@/i18n/navigation";
import { Combobox, type Choice } from "@/components/ui/Combobox";
import { StopName } from "@/components/ui/StopName";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { searchStops, type Stop, type StopMatch } from "@/lib/api";

export type StopChoice = Choice<Stop>;

type Props = {
  id: string;
  label: string;
  field: StopChoice;
  error?: string;
  onChange: (field: StopChoice) => void;
};

function StopOption({ stop }: { stop: StopMatch }) {
  const { stopPicker } = useText();
  const place = [stop.landmark, stop.area, stop.municipality].filter(Boolean).join(", ");
  const details = [stop.matchedAlias && stopPicker.alsoCalled(stop.matchedAlias), place].filter(Boolean).join(" · ");
  return (
    <>
      <span className="min-w-0">
        <span className="block font-medium text-text">
          <StopName stop={stop} />
        </span>
        {details && <span className="block text-sm text-muted">{details}</span>}
      </span>
      <VerificationBadge status={stop.verificationStatus} />
    </>
  );
}

export function StopPicker(props: Props) {
  const { stopPicker } = useText();
  const names = useNames();
  return (
    <Combobox<Stop, StopMatch>
      {...props}
      text={stopPicker}
      search={searchStops}
      toText={names.stop}
      renderOption={(stop) => <StopOption stop={stop} />}
    />
  );
}
