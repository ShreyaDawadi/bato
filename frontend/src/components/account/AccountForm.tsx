"use client";

/** The login form and the sign-up form: the same, except that sign-up asks for a name. */
import { Link, useLanguage, useRouter, useText } from "@/i18n/navigation";
import type { Text } from "@/i18n/text";
import { useSearchParams } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { TextField } from "@/components/ui/TextField";
import { ApiError, login, register } from "@/lib/api";
import { looksLikeEmail, newPasswordError, PasswordField } from "./PasswordField";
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

const FIELDS: FieldName[] = ["displayName", "email", "password"];

function findErrors(text: Text, mode: Mode, values: Record<FieldName, string>): Errors {
  const { errors: words } = text.login;
  const errors: Errors = {};
  if (!looksLikeEmail(values.email)) errors.email = words.email;
  if (values.password === "") errors.password = words.password;
  if (mode === "register") {
    const name = values.displayName.trim();
    if (name === "") errors.displayName = words.name;
    else if (name.length > NAME_MAX) errors.displayName = words.tooLong(NAME_MAX);
    errors.password = newPasswordError(text, values.password);
  }
  return errors;
}

function explain({ login: { errors: words } }: Text, error: unknown): { errors: Errors; message?: string } {
  if (error instanceof ApiError) {
    if (error.code === "INVALID_CREDENTIALS") return { errors: {}, message: words.wrong };
    if (error.code === "EMAIL_TAKEN") return { errors: { email: words.taken } };
    if (error.code === "RATE_LIMITED") return { errors: {}, message: words.rateLimited };
    const refused: Record<FieldName, string> = {
      displayName: words.nameRefused,
      email: words.email,
      password: words.passwordRefused,
    };
    const fields = error.fields.filter((field): field is FieldName => FIELDS.includes(field as FieldName));
    if (fields.length > 0) return { errors: Object.fromEntries(fields.map((field) => [field, refused[field]])) };
  }
  return { errors: {}, message: words.failed };
}

export function AccountForm({ mode }: { mode: Mode }) {
  const { user, setUser } = useSession();
  const router = useRouter();
  const text = useText();
  const language = useLanguage();
  const words = text.login;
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
    const found = findErrors(text, mode, values);
    showErrors(found);
    if (Object.values(found).some(Boolean)) return;

    busy.current = true;
    setSending(true);
    try {
      const { displayName, email, password } = values;
      setUser(await (mode === "login" ? login({ email, password }) : register({ displayName, email, password, language })));
      router.replace(next ?? "/");
    } catch (error) {
      const explained = explain(text, error);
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
        {words.loggedInAs} <strong>{user.displayName}</strong>.{" "}
        <Link href="/account" className="link">
          {words.goToAccount}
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
      {mode === "register" && <TextField label={words.name} autoComplete="name" {...fieldProps("displayName")} />}
      <TextField
        label={words.email}
        type="email"
        autoComplete={mode === "login" ? "username" : "email"}
        hint={mode === "register" ? words.emailHint : undefined}
        {...fieldProps("email")}
      />
      <PasswordField label={words.password} isNew={mode === "register"} {...fieldProps("password")} />
      <Button type="submit" className="w-full">
        {mode === "login" ? (sending ? words.loggingIn : words.logIn) : sending ? words.creating : words.create}
      </Button>
      {mode === "login" && (
        <p className="text-center text-sm">
          <Link href="/forgot-password" className="inline-block py-2 link">
            {words.forgot}
          </Link>
        </p>
      )}
      <p className="text-center text-sm text-muted">
        {mode === "login" ? words.noAccount : words.haveAccount}
        <Link
          href={`${mode === "login" ? "/register" : "/login"}${next ? `?${new URLSearchParams({ next })}` : ""}`}
          className="inline-block py-2 link"
        >
          {mode === "login" ? words.createOne : words.logIn}
        </Link>
      </p>
    </form>
  );
}
