"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/components/account/SessionProvider";
import { BatoLogo } from "@/components/brand/BatoLogo";

function NavLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-muted hover:bg-mint hover:text-primary focus-visible:outline-2 focus-visible:outline-primary aria-[current=page]:text-primary aria-[current=page]:underline aria-[current=page]:decoration-accent aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8"
      >
        {label}
      </Link>
    </li>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const { user } = useSession();
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
        <Link href="/" aria-label="Bato home" className="rounded-lg focus-visible:outline-2 focus-visible:outline-primary">
          <BatoLogo size={36} />
        </Link>
        <nav aria-label="Main">
          <ul className="flex min-w-44 gap-1">
            <NavLink href="/" label="Journeys" active={pathname === "/" || pathname === "/journeys"} />
            {/* Nothing until we know, so "Log in" does not flash for someone who already is. */}
            {user === null && (
              <NavLink href="/login" label="Log in" active={pathname === "/login" || pathname === "/register"} />
            )}
            {user && <NavLink href="/account" label="Account" active={pathname === "/account"} />}
          </ul>
        </nav>
      </div>
    </header>
  );
}
