import type { ReactNode } from "react";

type Props = {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  /** Shown at the end of the label line, e.g. a "Show password" button. */
  action?: ReactNode;
  children: ReactNode;
};

/** Looks shared by text fields, text areas and selects. */
export const controlStyle =
  "w-full rounded-xl border border-border bg-background px-4 text-base text-text focus:outline-2 focus:outline-primary aria-invalid:border-error";

/** Connects a control to its hint and error for screen readers. */
export const describe = ({ id, hint, error }: { id: string; hint?: string; error?: string }) => ({
  id,
  "aria-invalid": error ? true : undefined,
  "aria-describedby": [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined,
});

/** A label above a control, with an optional hint and error below it. */
export function Field({ id, label, hint, error, action, children }: Props) {
  return (
    <div>
      <div className="mb-1.5 flex items-end justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold text-text">
          {label}
        </label>
        {action}
      </div>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-error">
          {error}
        </p>
      )}
    </div>
  );
}
