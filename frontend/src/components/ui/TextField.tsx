import type { ComponentProps, ReactNode } from "react";
import { controlStyle, describe, Field } from "./Field";

type Props = Omit<ComponentProps<"input">, "id"> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  action?: ReactNode;
};

export function TextField({ id, label, hint, error, action, ...props }: Props) {
  return (
    <Field id={id} label={label} hint={hint} error={error} action={action}>
      <input {...describe({ id, hint, error })} className={`h-12 ${controlStyle}`} {...props} />
    </Field>
  );
}
