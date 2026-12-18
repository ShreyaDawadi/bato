import type { ComponentProps } from "react";

const styles = {
  primary: "bg-primary text-white hover:bg-primary-deep",
  quiet: "border border-border bg-surface text-primary hover:bg-mint",
};

type Props = ComponentProps<"button"> & { variant?: keyof typeof styles };

/** At least 44 px high, so it is easy to tap. */
export function Button({ variant = "primary", className = "", type = "button", ...props }: Props) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
