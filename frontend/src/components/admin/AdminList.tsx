"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { controlStyle, Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { TextField } from "@/components/ui/TextField";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import type { AdminFilter, VerificationStatus } from "@/lib/api";

type Item = { id: string; verificationStatus: VerificationStatus; isActive: boolean };

type Props<T> = {
  /** What the list contains, e.g. "stop" and "stops". */
  noun: [one: string, many: string];
  searchLabel: string;
  /** The page of one item is `${path}/${id}`, and of a new one `${path}/new`. */
  path: "/admin/stops" | "/admin/routes";
  /** Must be the same function at every render. */
  load: (filter: AdminFilter, offset: number, signal?: AbortSignal) => Promise<{ total: number; items: T[] }>;
  renderName: (item: T) => ReactNode;
  renderDetails: (item: T) => ReactNode;
};

const filters = {
  all: { label: "All", status: "", active: "" },
  unverified: { label: "Not verified", status: "unverified", active: "" },
  community: { label: "Reported by users", status: "community", active: "" },
  verified: { label: "Verified", status: "verified", active: "" },
  hidden: { label: "Hidden from the public", status: "", active: "false" },
};
type FilterName = keyof typeof filters;

// Wait for a short pause in typing, so we do not send a request per letter.
const TYPING_PAUSE_MS = 300;

/** A searchable list of stops or routes, including hidden ones. */
export function AdminList<T extends Item>(props: Props<T>) {
  const { noun, path, searchLabel } = props;
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<FilterName>("all");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="space-y-6">
      <Link
        href={`${path}/new`}
        className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-semibold text-white hover:bg-primary-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Add a {noun[0]}
      </Link>
      <form
        role="search"
        aria-label={`Find a ${noun[0]}`}
        onSubmit={(event) => {
          event.preventDefault();
          clearTimeout(timer.current);
          setQ(text.trim());
        }}
        className="grid gap-4 sm:grid-cols-2"
      >
        <TextField
          id={`admin-${noun[0]}-text`}
          label={searchLabel}
          type="search"
          autoComplete="off"
          maxLength={100}
          value={text}
          onChange={(event) => {
            const next = event.target.value;
            setText(next);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => setQ(next.trim()), TYPING_PAUSE_MS);
          }}
        />
        <Field id={`admin-${noun[0]}-filter`} label="Show">
          <select
            id={`admin-${noun[0]}-filter`}
            value={filter}
            onChange={(event) => setFilter(event.target.value as FilterName)}
            className={`h-12 ${controlStyle}`}
          >
            {Object.entries(filters).map(([name, { label }]) => (
              <option key={name} value={name}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </form>
      <Matches key={`${filter} ${q}`} q={q} filter={filter} {...props} />
    </div>
  );
}

type State<T> = { kind: "loading" } | { kind: "error" } | { kind: "loaded"; total: number; items: T[] };

function Matches<T extends Item>({
  q,
  filter,
  noun: [one, many],
  path,
  load,
  renderName,
  renderDetails,
}: Props<T> & { q: string; filter: FilterName }) {
  const { status, active } = filters[filter];
  const [state, setState] = useState<State<T>>({ kind: "loading" });
  // Changing this number loads the list again.
  const [attempt, setAttempt] = useState(0);
  const [moreFailed, setMoreFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    load({ q, status, active }, 0, controller.signal)
      .then((found) => setState({ kind: "loaded", ...found }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ kind: "error" });
      });
    return () => controller.abort();
  }, [load, q, status, active, attempt]);

  async function showMore(shown: T[]) {
    setMoreFailed(false);
    try {
      const { total, items } = await load({ q, status, active }, shown.length);
      const known = new Set(shown.map((item) => item.id));
      setState({ kind: "loaded", total, items: [...shown, ...items.filter((item) => !known.has(item.id))] });
    } catch {
      setMoreFailed(true);
    }
  }

  if (state.kind === "loading") {
    return (
      <p role="status" className="text-muted">
        Loading {many}…
      </p>
    );
  }
  if (state.kind === "error") {
    return (
      <div className="space-y-4">
        <Notice kind="error">The {many} could not be loaded.</Notice>
        <Button
          variant="quiet"
          onClick={() => {
            setState({ kind: "loading" });
            setAttempt(attempt + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <p role="status" className="text-sm text-muted">
        {state.total === 0 ? `No ${one} found.` : `${state.total} ${state.total === 1 ? one : many}`}
      </p>
      <ul className="space-y-3">
        {state.items.map((item) => (
          <li key={item.id}>
            <Link
              href={`${path}/${item.id}`}
              className="block rounded-2xl border border-border bg-surface p-4 shadow-sm hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-text">
                {renderName(item)}
                <VerificationBadge status={item.verificationStatus} />
                {!item.isActive && <HiddenBadge />}
              </span>
              <span className="block text-sm break-words text-muted">{renderDetails(item)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {state.items.length < state.total && (
        <>
          {moreFailed && <Notice kind="error">More {many} could not be loaded.</Notice>}
          <Button variant="quiet" onClick={() => showMore(state.items)}>
            Show more
          </Button>
        </>
      )}
    </div>
  );
}

export function HiddenBadge() {
  return <span className="rounded-full bg-border px-2 py-0.5 text-xs font-medium text-text">Hidden</span>;
}
