"use client";

import { Link } from "@/i18n/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { fetchAdminChanges, type AdminChange, type ChangeSubject } from "@/lib/api";

const fieldLabels: Record<string, string> = {
  name: "Name",
  nameNe: "Name in Nepali",
  area: "Area",
  municipality: "Municipality",
  landmark: "Landmark",
  location: "Location",
  aliases: "Other names",
  isActive: "Shown to the public",
  verificationStatus: "Status",
  routeName: "Route name",
  routeCode: "Route code",
  directionLabel: "Direction",
  vehicleType: "Vehicle",
  reverseRoute: "Return route",
  stops: "Stops",
  message: "Message",
  status: "Decision",
  reviewerNote: "Reply to the sender",
  email: "Email",
  displayName: "Name",
  role: "Role",
};

const statusLabels: Record<string, string> = {
  unverified: "Not verified",
  community: "Reported by users",
  verified: "Verified",
  pending: "Waiting",
  approved: "Accepted",
  rejected: "Not accepted",
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** A value from the record as words. Unknown shapes still show, as JSON. */
function show(field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") {
    return field === "verificationStatus" || field === "status" ? (statusLabels[value] ?? value) : value;
  }
  if (field === "location" && isRecord(value)) return `${value.latitude}, ${value.longitude}`;
  if (field === "reverseRoute" && isRecord(value)) return `${value.routeName} (${value.directionLabel})`;
  if (Array.isArray(value)) {
    if (value.length === 0) return "—";
    const names = value.map((item) => (isRecord(item) ? (item.alias ?? item.name) : item));
    return names.join(field === "stops" ? " → " : ", ");
  }
  return JSON.stringify(value);
}

const subjectWords: Record<ChangeSubject, string> = {
  stop: "stop",
  route: "route",
  suggestion: "suggestion",
  user: "account",
};

/** What happened, as a sentence. `own` leaves out the item, on the page of the item itself. */
function Summary({ change, own }: { change: AdminChange; own: boolean }) {
  const href =
    change.subject === "stop" || change.subject === "route" ? `/admin/${change.subject}s/${change.subjectId}` : null;
  const item = own ? (
    `this ${subjectWords[change.subject]}`
  ) : (
    <>
      {subjectWords[change.subject]}{" "}
      {href ? (
        <Link href={href} className="link">
          {change.name}
        </Link>
      ) : (
        <strong>{change.subject === "suggestion" ? `“${change.name}”` : change.name}</strong>
      )}
    </>
  );
  const verb = {
    created: <>added {item}</>,
    changed: <>changed {item}</>,
    approved: <>accepted {item}</>,
    rejected: <>turned down {item}</>,
    made_admin: <>made {item} an admin</>,
    removed_admin: <>removed admin rights from {item}</>,
  }[change.action];
  return (
    <p>
      <strong>{change.admin.name}</strong> {verb}
    </p>
  );
}

const when = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

function ChangeItem({ change, own }: { change: AdminChange; own: boolean }) {
  const added = change.before === null;
  return (
    <li className="space-y-2 rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <Summary change={change} own={own} />
        <time dateTime={change.createdAt} className="text-sm text-muted">
          {when.format(new Date(change.createdAt))}
        </time>
      </div>
      {change.fields.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-primary">
            {added ? "Details" : `What changed: ${change.fields.map((field) => fieldLabels[field] ?? field).join(", ")}`}
          </summary>
          <table className="mt-2 w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="py-1 pr-4 font-medium">
                  Field
                </th>
                {!added && (
                  <th scope="col" className="py-1 pr-4 font-medium">
                    Before
                  </th>
                )}
                <th scope="col" className="py-1 font-medium">
                  {added ? "Value" : "After"}
                </th>
              </tr>
            </thead>
            <tbody>
              {change.fields.map((field) => (
                <tr key={field} className="border-b border-border align-top last:border-0">
                  <th scope="row" className="py-1 pr-4 font-normal text-muted">
                    {fieldLabels[field] ?? field}
                  </th>
                  {!added && <td className="py-1 pr-4 break-words">{show(field, change.before?.[field])}</td>}
                  <td className="py-1 break-words">{show(field, change.after?.[field])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </li>
  );
}

type ListState = { kind: "loading" } | { kind: "error" } | { kind: "loaded"; total: number; changes: AdminChange[] };

type Props = {
  subject?: ChangeSubject;
  /** Only the changes of this item; needs subject. */
  subjectId?: string;
  empty: string;
};

/** The record of changes, latest first, with a button for older ones. Give it a new key to load it again. */
export function ChangeList({ subject, subjectId, empty }: Props) {
  const [list, setList] = useState<ListState>({ kind: "loading" });
  // Changing this number loads the list again.
  const [attempt, setAttempt] = useState(0);
  const [moreFailed, setMoreFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchAdminChanges({ subject, subjectId }, 0, controller.signal)
      .then((loaded) => setList({ kind: "loaded", ...loaded }))
      .catch(() => {
        if (!controller.signal.aborted) setList({ kind: "error" });
      });
    return () => controller.abort();
  }, [subject, subjectId, attempt]);

  async function showMore(shown: number) {
    setMoreFailed(false);
    try {
      const more = await fetchAdminChanges({ subject, subjectId }, shown);
      setList((current) => {
        if (current.kind !== "loaded") return current;
        const known = new Set(current.changes.map((change) => change.id));
        const added = more.changes.filter((change) => !known.has(change.id));
        return { kind: "loaded", total: more.total, changes: [...current.changes, ...added] };
      });
    } catch {
      setMoreFailed(true);
    }
  }

  if (list.kind === "loading") return <p className="text-muted">Loading…</p>;
  if (list.kind === "error") {
    return (
      <div className="space-y-4">
        <Notice kind="error">The changes could not be loaded.</Notice>
        <Button
          variant="quiet"
          onClick={() => {
            setList({ kind: "loading" });
            setAttempt(attempt + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  }
  if (list.total === 0) return <p className="text-muted">{empty}</p>;
  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {list.changes.map((change) => (
          <ChangeItem key={change.id} change={change} own={subjectId !== undefined} />
        ))}
      </ul>
      {list.changes.length < list.total && (
        <>
          {moreFailed && <Notice kind="error">Older changes could not be loaded.</Notice>}
          <Button variant="quiet" onClick={() => showMore(list.changes.length)}>
            Show older changes
          </Button>
        </>
      )}
    </div>
  );
}
