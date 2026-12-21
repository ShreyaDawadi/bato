import type { ReactNode } from "react";

const styles = {
  info: "border-secondary/30 bg-lilac",
  warning: "border-warning/50 bg-warning/10",
  error: "border-error/40 bg-error/10",
};

/** A boxed message. Errors are announced by screen readers straight away. */
export function Notice({ kind, children }: { kind: keyof typeof styles; children: ReactNode }) {
  return (
    <div
      role={kind === "error" ? "alert" : undefined}
      className={`rounded-xl border px-4 py-3 text-sm leading-relaxed text-text ${styles[kind]}`}
    >
      {children}
    </div>
  );
}
