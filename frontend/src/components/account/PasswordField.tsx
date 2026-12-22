"use client";

import { useState, type ComponentProps } from "react";
import { TextField } from "@/components/ui/TextField";
import { useText } from "@/i18n/navigation";
import type { Text } from "@/i18n/text";

// The same limits as the API, which checks them again.
const PASSWORD_MIN = 10;
const PASSWORD_MAX = 128;

/** What is wrong with a new password, or undefined. */
export function newPasswordError(text: Text, password: string): string | undefined {
  if (password.length < PASSWORD_MIN) return text.password.tooShort(PASSWORD_MIN);
  if (password.length > PASSWORD_MAX) return text.password.tooLong(PASSWORD_MAX);
}

export const looksLikeEmail = (text: string) => /^\S+@\S+\.\S+$/.test(text.trim());

type Props = Omit<ComponentProps<typeof TextField>, "type" | "autoComplete" | "hint" | "action"> & {
  /** A password that is being chosen, not one that exists already. */
  isNew: boolean;
};

/** A password field with a button that shows what was typed. */
export function PasswordField({ isNew, ...props }: Props) {
  const [shown, setShown] = useState(false);
  const { password } = useText();
  return (
    <TextField
      type={shown ? "text" : "password"}
      autoComplete={isNew ? "new-password" : "current-password"}
      hint={isNew ? password.hint(PASSWORD_MIN) : undefined}
      action={
        <button
          type="button"
          aria-pressed={shown}
          onClick={() => setShown(!shown)}
          className="-mb-2 min-h-11 cursor-pointer px-1 text-sm link"
        >
          {password.show}
        </button>
      }
      {...props}
    />
  );
}
