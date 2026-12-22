"use client";

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { forgetOfflineData } from "@/components/layout/Offline";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { TextField } from "@/components/ui/TextField";
import { useText } from "@/i18n/navigation";
import type { Text } from "@/i18n/text";
import { ApiError, changeEmail, changePassword, deleteAccount, logoutOtherDevices, type User } from "@/lib/api";
import { looksLikeEmail, newPasswordError, PasswordField } from "./PasswordField";
import { useSession } from "./SessionProvider";

type Errors = Partial<Record<"password" | "new" | "email", string>>;

/** What went wrong, for the field it belongs to or for the whole form. */
function explain(text: Text, error: unknown): { errors: Errors; notice?: string } {
  const code = error instanceof ApiError ? error.code : "";
  if (code === "PASSWORD_INCORRECT") return { errors: { password: text.security.wrongPassword } };
  if (code === "EMAIL_TAKEN") return { errors: { email: text.security.email.taken } };
  if (code === "RATE_LIMITED") return { errors: {}, notice: text.security.rateLimited };
  return { errors: {}, notice: text.login.errors.failed };
}

/**
 * The state every form here shares: field errors, a message for the whole form,
 * and one request at a time. `run` returns whether it worked.
 */
function useForm(fields: Record<keyof Errors, string>) {
  const text = useText();
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<string>();
  const busy = useRef(false);

  async function run(found: Errors, work: () => Promise<void>): Promise<boolean> {
    if (busy.current) return false;
    setNotice(undefined);
    setErrors(found);
    const first = (Object.keys(fields) as (keyof Errors)[]).find((field) => found[field]);
    if (first) {
      document.getElementById(fields[first])?.focus();
      return false;
    }
    busy.current = true;
    try {
      await work();
      return true;
    } catch (problem) {
      const result = explain(text, problem);
      setErrors(result.errors);
      setNotice(result.notice);
      const field = (Object.keys(fields) as (keyof Errors)[]).find((name) => result.errors[name]);
      if (field) document.getElementById(fields[field])?.focus();
      return false;
    } finally {
      busy.current = false;
    }
  }
  const clear = (field: keyof Errors) => setErrors((now) => ({ ...now, [field]: undefined }));
  return { errors, notice, run, clear };
}

function Disclosure({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="group">
      <summary className="inline-flex min-h-11 cursor-pointer items-center link">{summary}</summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

/** Password, email and other devices. Nothing for guests. */
export function AccountSecurity() {
  const { user } = useSession();
  const { security } = useText();
  if (!user) return null;
  return (
    <section aria-labelledby="security" className="space-y-3 card">
      <h2 id="security" className="section-title">
        {security.heading}
      </h2>
      <Disclosure summary={security.password.summary}>
        <ChangePassword />
      </Disclosure>
      <Disclosure summary={security.email.summary}>
        <ChangeEmail user={user} />
      </Disclosure>
      <OtherDevices />
    </section>
  );
}

function ChangePassword() {
  const id = useId();
  const text = useText();
  const words = text.security.password;
  const ids = { password: `${id}-current`, new: `${id}-new`, email: "" };
  const { errors, notice, run, clear } = useForm(ids);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [done, setDone] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setDone(false);
    const found = {
      password: current ? undefined : text.login.errors.password,
      new: newPasswordError(text, next),
    };
    if (await run(found, () => changePassword({ currentPassword: current, newPassword: next }))) {
      setCurrent("");
      setNext("");
      setDone(true);
    }
  }

  return (
    <form method="post" noValidate onSubmit={handleSubmit} className="space-y-4">
      {notice && <Notice kind="error">{notice}</Notice>}
      <PasswordField
        id={ids.password}
        label={words.current}
        isNew={false}
        value={current}
        error={errors.password}
        onChange={(event) => {
          setCurrent(event.target.value);
          clear("password");
        }}
      />
      <PasswordField
        id={ids.new}
        label={words.new}
        isNew
        value={next}
        error={errors.new}
        onChange={(event) => {
          setNext(event.target.value);
          clear("new");
        }}
      />
      <Button type="submit">{words.save}</Button>
      <div role="status">{done && <p className="text-sm text-muted">{words.done}</p>}</div>
    </form>
  );
}

function ChangeEmail({ user }: { user: User }) {
  const id = useId();
  const text = useText();
  const words = text.security.email;
  const { setUser } = useSession();
  const ids = { email: `${id}-email`, password: `${id}-password`, new: "" };
  const { errors, notice, run, clear } = useForm(ids);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setDone(false);
    const wanted = email.trim().toLowerCase();
    const found = {
      email: !looksLikeEmail(wanted) ? text.login.errors.email : wanted === user.email ? words.same : undefined,
      password: password ? undefined : text.login.errors.password,
    };
    if (await run(found, async () => setUser(await changeEmail({ email: wanted, password })))) {
      setEmail("");
      setPassword("");
      setDone(true);
    }
  }

  return (
    <form method="post" noValidate onSubmit={handleSubmit} className="space-y-4">
      {notice && <Notice kind="error">{notice}</Notice>}
      <TextField
        id={ids.email}
        label={words.new}
        hint={words.hint}
        type="email"
        autoComplete="email"
        value={email}
        error={errors.email}
        onChange={(event) => {
          setEmail(event.target.value);
          clear("email");
        }}
      />
      <PasswordField
        id={ids.password}
        label={words.password}
        isNew={false}
        value={password}
        error={errors.password}
        onChange={(event) => {
          setPassword(event.target.value);
          clear("password");
        }}
      />
      <Button type="submit">{words.save}</Button>
      <div role="status">{done && <p className="text-sm text-muted">{words.done}</p>}</div>
    </form>
  );
}

function OtherDevices() {
  const text = useText();
  const words = text.security.devices;
  const [result, setResult] = useState<string>();
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  async function handleClick() {
    if (busy.current) return;
    busy.current = true;
    setResult(undefined);
    setFailed(false);
    try {
      setResult(words.done(await logoutOtherDevices()));
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
    }
  }

  return (
    <div className="space-y-2 border-t border-border pt-4">
      <p className="text-sm text-muted">{words.text}</p>
      <Button variant="quiet" onClick={handleClick}>
        {words.button}
      </Button>
      <div role="status">{result && <p className="text-sm text-muted">{result}</p>}</div>
      {failed && <Notice kind="error">{text.login.errors.failed}</Notice>}
    </div>
  );
}

/** Its own card, at the end of the page. The password keeps anyone from deleting by accident. */
export function DeleteAccount() {
  const id = useId();
  const text = useText();
  const words = text.security.delete;
  const { user, setUser } = useSession();
  const ids = { password: `${id}-password`, new: "", email: "" };
  const { errors, notice, run, clear } = useForm(ids);
  const [password, setPassword] = useState("");
  const [deleted, setDeleted] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = { password: password ? undefined : text.login.errors.password };
    if (await run(found, () => deleteAccount(password))) {
      await forgetOfflineData(); // the saved journeys of this account must not stay on the device
      setDeleted(true);
      setUser(null);
    }
  }

  if (deleted) {
    return (
      <div role="status">
        <Notice kind="info">{words.done}</Notice>
      </div>
    );
  }
  if (!user) return null;
  return (
    <section aria-labelledby={`${id}-heading`} className="card">
      <h2 id={`${id}-heading`} className="section-title">
        {words.heading}
      </h2>
      <form method="post" noValidate onSubmit={handleSubmit} className="mt-3 space-y-4">
        <p className="text-sm text-muted">{words.text}</p>
        {notice && <Notice kind="error">{notice}</Notice>}
        <PasswordField
          id={ids.password}
          label={words.password}
          isNew={false}
          value={password}
          error={errors.password}
          onChange={(event) => {
            setPassword(event.target.value);
            clear("password");
          }}
        />
        <Button type="submit" variant="quiet">
          {words.button}
        </Button>
      </form>
    </section>
  );
}
