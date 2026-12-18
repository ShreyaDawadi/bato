"use client";

/** The login form and the sign-up form: the same, except that sign-up asks for a name. */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { TextField } from "@/components/ui/TextField";
import { ApiError, login, register } from "@/lib/api";
import { useSession } from "./SessionProvider";

type FieldName = "displayName" | "email" | "password";
type Errors = Partial<Record<FieldName, string>>;
type Mode = "login" | "register";

// The same limits as the API, which checks them again.
const PASSWORD_MIN = 10;
const PASSWORD_MAX = 128;
const NAME_MAX = 80;

/**
 * The page to open after login, from ?next=. Only plain paths on this site are
 * accepted, so a link cannot use our login page to send people elsewhere.
 */
const safeNext = (next: string | null) => (next && /^\/[a-z][\w\-/?=&]*$/.test(next) ? next : null);

const refused: Record<FieldName, string> = {
  displayName: "This name cannot be used.",
  email: "Enter an email address like name@example.com.",
  password: "This password cannot be used.",
};

function findErrors(mode: Mode, values: Record<FieldName, string>): Errors {
  const errors: Errors = {};
  if (!/^\S+@\S+\.\S+$/.test(values.email.trim())) errors.email = refused.email;
  if (values.password === "") errors.password = "Enter your password.";
  else if (values.password.length > PASSWORD_MAX) errors.password = `Use at most ${PASSWORD_MAX} characters.`;
  if (mode === "register") {
    const name = values.displayName.trim();
    if (name === "") errors.displayName = "Enter your name.";
    else if (name.length > NAME_MAX) errors.displayName = `Use at most ${NAME_MAX} characters.`;
    if (values.password.length < PASSWORD_MIN) errors.password = `Use at least ${PASSWORD_MIN} characters.`;
  }
  return errors;
}

function explain(error: unknown): { errors: Errors; message?: string } {
  if (error instanceof ApiError) {
    if (error.code === "INVALID_CREDENTIALS") return { errors: {}, message: "Email or password is incorrect." };
    if (error.code === "EMAIL_TAKEN") {
      return { errors: { email: "This email already has an account. Log in instead." } };
    }
    if (error.code === "RATE_LIMITED") {
      return { errors: {}, message: "Too many attempts. Please wait 15 minutes and try again." };
    }
    const fields = error.fields.filter((field): field is FieldName => field in refused);
    if (fields.length > 0) return { errors: Object.fromEntries(fields.map((field) => [field, refused[field]])) };
  }
  return { errors: {}, message: "Something went wrong. Please try again." };
}

export function AccountForm({ mode }: { mode: Mode }) {
  const { user, setUser } = useSession();
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const id = useId();
  const [values, setValues] = useState({ displayName: "", email: "", password: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string>();
  const [showPassword, setShowPassword] = useState(false);
  const [sending, setSending] = useState(false);
  // State only changes at the next render; this stops a very fast second click.
  const busy = useRef(false);

  function showErrors(found: Errors) {
    setErrors(found);
    const first = (["displayName", "email", "password"] as const).find((name) => found[name]);
    if (first) document.getElementById(`${id}-${first}`)?.focus();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    setMessage(undefined);
    const found = findErrors(mode, values);
    showErrors(found);
    if (Object.keys(found).length > 0) return;

    busy.current = true;
    setSending(true);
    try {
      const { displayName, email, password } = values;
      setUser(await (mode === "login" ? login({ email, password }) : register({ displayName, email, password })));
      router.replace(next ?? "/");
    } catch (error) {
      const explained = explain(error);
      setMessage(explained.message);
      showErrors(explained.errors);
    } finally {
      // Next.js keeps recent pages in memory; do not leave a password in one.
      setValues((current) => ({ ...current, password: "" }));
      busy.current = false;
      setSending(false);
    }
  }

  const fieldProps = (name: FieldName) => ({
    id: `${id}-${name}`,
    name,
    value: values[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) => {
      setValues({ ...values, [name]: event.target.value });
      setErrors({ ...errors, [name]: undefined });
    },
  });

  if (user) {
    return (
      <Notice kind="info">
        You are logged in as <strong>{user.displayName}</strong>.{" "}
        <Link href="/account" className="font-semibold text-primary underline">
          Go to your account
        </Link>
      </Notice>
    );
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={handleSubmit}
      className="space-y-5 rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-6"
    >
      {message && <Notice kind="error">{message}</Notice>}
      {mode === "register" && <TextField label="Name" autoComplete="name" {...fieldProps("displayName")} />}
      <TextField
        label="Email"
        type="email"
        autoComplete={mode === "login" ? "username" : "email"}
        {...fieldProps("email")}
      />
      <TextField
        label="Password"
        type={showPassword ? "text" : "password"}
        autoComplete={mode === "login" ? "current-password" : "new-password"}
        hint={
          mode === "login"
            ? undefined
            : `At least ${PASSWORD_MIN} characters. Keep it safe: a forgotten password cannot be reset yet.`
        }
        action={
          <button
            type="button"
            aria-pressed={showPassword}
            onClick={() => setShowPassword(!showPassword)}
            className="cursor-pointer rounded px-2 py-1 text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
          >
            Show password
          </button>
        }
        {...fieldProps("password")}
      />
      <Button type="submit" className="w-full">
        {mode === "login" ? (sending ? "Logging in…" : "Log in") : sending ? "Creating account…" : "Create account"}
      </Button>
      <p className="text-center text-sm text-muted">
        {mode === "login" ? "No account yet? " : "Already have an account? "}
        <Link
          href={`${mode === "login" ? "/register" : "/login"}${next ? `?${new URLSearchParams({ next })}` : ""}`}
          className="inline-block rounded py-2 font-semibold text-primary underline focus-visible:outline-2 focus-visible:outline-primary"
        >
          {mode === "login" ? "Create one" : "Log in"}
        </Link>
      </p>
    </form>
  );
}
