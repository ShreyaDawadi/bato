import { controlStyle, describe, Field } from "@/components/ui/Field";
import type { VerificationStatus } from "@/lib/api";

// "demo" is missing on purpose: only the development seed makes demo data.
type Status = Exclude<VerificationStatus, "demo">;

type Props = { id: string; hint: string; value: Status; onChange: (value: Status) => void };

export function StatusField({ id, hint, value, onChange }: Props) {
  return (
    <Field id={id} label="How sure are we?" hint={hint}>
      <select
        {...describe({ id, hint })}
        value={value}
        onChange={(event) => onChange(event.target.value as Status)}
        className={`h-12 ${controlStyle}`}
      >
        <option value="unverified">Not verified</option>
        <option value="community">Reported by users</option>
        <option value="verified">Verified</option>
      </select>
    </Field>
  );
}
