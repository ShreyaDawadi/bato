"use client";

/** The login form and the sign-up form: the same, except that sign-up asks for a name. */
import { Link, useRouter } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { TextField } from "@/components/ui/TextField";
import { ApiError, login, register } from "@/lib/api";
import { EMAIL_ERROR, looksLikeEmail, newPasswordError, PasswordField } from "./PasswordField";
import { useSession } from "./SessionProvider";

type FieldName = "displayName" | "email" | "password";
type Errors = Partial<Record<FieldName, string>>;
type Mode = "login" | "register";

// The same limit as the API, which checks it again.
const NAME_MAX = 80;

/**
 * The page to open after login, from ?next=. Only plain paths on this site are
 * accepted, so a link cannot use our login page to send people elsewhere.
 */
const safeNext = (next: string | null) => (next && /^\/[a-z][\w\-/?=&]*$/.test(next) ? next : null);

const refused: Record<FieldName, string> = {
  displayName: "This name cannot be used.",
  email: EMAIL_ERROR,
  password: "This password cannot be used.",
};

function findErrors(mode: Mode, values: Record<FieldName, string>): Errors {
  const errors: Errors = {};
  if (!looksLikeEmail(values.email)) errors.email = EMAIL_ERROR;
  if (values.password === "") errors.password = "Enter your password.";
  if (mode === "register") {
    const name = values.displayName.trim();
    if (name === "") errors.displayName = "Enter your name.";
    else if (name.length > NAME_MAX) errors.displayName = `Use at most ${NAME_MAX} characters.`;
    errors.password = newPasswordError(values.password);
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
    if (Object.values(found).some(Boolean)) return;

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
        <Link href="/account" className="link">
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
      className="space-y-5 card"
    >
      {message && <Notice kind="error">{message}</Notice>}
      {mode === "register" && <TextField label="Name" autoComplete="name" {...fieldProps("displayName")} />}
      <TextField
        label="Email"
        type="email"
        autoComplete={mode === "login" ? "username" : "email"}
        hint={mode === "register" ? "We send you a link to confirm it." : undefined}
        {...fieldProps("email")}
      />
      <PasswordField label="Password" isNew={mode === "register"} {...fieldProps("password")} />
      <Button type="submit" className="w-full">
        {mode === "login" ? (sending ? "Logging in…" : "Log in") : sending ? "Creating account…" : "Create account"}
      </Button>
      {mode === "login" && (
        <p className="text-center text-sm">
          <Link href="/forgot-password" className="inline-block py-2 link">
            Forgot your password?
          </Link>
        </p>
      )}
      <p className="text-center text-sm text-muted">
        {mode === "login" ? "No account yet? " : "Already have an account? "}
        <Link
          href={`${mode === "login" ? "/register" : "/login"}${next ? `?${new URLSearchParams({ next })}` : ""}`}
          className="inline-block py-2 link"
        >
          {mode === "login" ? "Create one" : "Log in"}
        </Link>
      </p>
    </form>
  );
}
