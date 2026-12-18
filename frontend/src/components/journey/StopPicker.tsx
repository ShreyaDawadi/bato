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
  const place = [stop.landmark, stop.area, stop.municipality].filter(Boolean).join(", ");
  const details = [stop.matchedAlias && `Also called ${stop.matchedAlias}`, place].filter(Boolean).join(" · ");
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
  return (
    <Combobox<Stop, StopMatch>
      {...props}
      noun={["stop", "stops"]}
      search={searchStops}
      toText={(stop) => stop.name}
      renderOption={(stop) => <StopOption stop={stop} />}
    />
  );
}
