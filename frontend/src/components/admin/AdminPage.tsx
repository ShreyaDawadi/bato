"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useSession } from "@/components/account/SessionProvider";
import { Notice } from "@/components/ui/Notice";

const sections = [
  { href: "/admin", label: "Suggestions" },
  { href: "/admin/stops", label: "Stops" },
  { href: "/admin/routes", label: "Routes" },
] as const;

type Props = {
  title: string;
  intro?: string;
  section: (typeof sections)[number]["href"];
  children: ReactNode;
};

/**
 * Title, menu and role check of every admin page. The check only keeps the
 * page tidy: the API checks the role again on every request, and that is what
 * protects the data.
 */
export function AdminPage({ title, intro, section, children }: Props) {
  const { user } = useSession();
  return (
    <div className="space-y-6">
      {user?.role === "admin" && (
        <nav aria-label="Admin">
          <ul className="flex gap-6 border-b border-border">
            {sections.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={href === section ? "page" : undefined}
                  className="flex min-h-11 items-center border-b-2 border-transparent text-sm font-medium text-muted hover:text-primary focus-visible:outline-2 focus-visible:outline-primary aria-[current=page]:border-accent aria-[current=page]:text-primary"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div className="space-y-2">
        <h1 className="font-heading text-3xl font-bold tracking-tight text-text">{title}</h1>
        {intro && <p className="text-muted">{intro}</p>}
      </div>
      {user === undefined && (
        <p role="status" className="text-muted">
          Loading…
        </p>
      )}
      {user === null && (
        <Notice kind="info">
          This page is for admins.{" "}
          <Link href={`/login?next=${section}`} className="font-semibold text-primary underline">
            Log in
          </Link>
        </Notice>
      )}
      {user?.role === "user" && <Notice kind="info">This page is for admins only.</Notice>}
      {user?.role === "admin" && children}
    </div>
  );
}
