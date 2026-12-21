import type { ComponentProps } from "react";

const styles = {
  primary: "bg-brand text-primary-deep hover:bg-brand-strong",
  quiet: "border border-border bg-surface text-primary hover:bg-lilac",
};

type Props = ComponentProps<"button"> & { variant?: keyof typeof styles };

/** At least 44 px high, so it is easy to tap. */
export function Button({ variant = "primary", className = "", type = "button", ...props }: Props) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 font-semibold transition-colors ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
