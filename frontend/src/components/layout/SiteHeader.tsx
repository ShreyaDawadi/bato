"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { useSession } from "@/components/account/SessionProvider";
import { BatoLogo } from "@/components/brand/BatoLogo";

function NavLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className="flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-muted sm:px-3 hover:bg-mint hover:text-primary focus-visible:outline-2 focus-visible:outline-primary aria-[current=page]:text-primary aria-[current=page]:underline aria-[current=page]:decoration-accent aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8"
      >
        {label}
      </Link>
    </li>
  );
}

function NavLinks({ pathname }: { pathname: string }) {
  const { user } = useSession();
  return (
    <ul className="flex gap-1">
      <NavLink href="/" label="Journeys" active={pathname === "/" || pathname === "/journeys"} />
      <NavLink href="/routes" label="Routes" active={pathname.startsWith("/routes")} />
      {/* An empty space until we know, so "Log in" does not flash for someone who already is. */}
      {user === undefined && <li className="w-17 sm:w-19" aria-hidden />}
      {user === null && (
        <NavLink href="/login" label="Log in" active={pathname === "/login" || pathname === "/register"} />
      )}
      {user && <NavLink href="/account" label="Account" active={pathname === "/account"} />}
    </ul>
  );
}

function CurrentNavLinks() {
  return <NavLinks pathname={usePathname()} />;
}

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
        <Link href="/" aria-label="Bato home" className="rounded-lg focus-visible:outline-2 focus-visible:outline-primary">
          <BatoLogo size={36} />
        </Link>
        <nav aria-label="Main">
          {/* A route's address (/routes/5) is unknown when its page is built, so
              the links are built without a highlight and get it in the browser. */}
          <Suspense fallback={<NavLinks pathname="" />}>
            <CurrentNavLinks />
          </Suspense>
        </nav>
      </div>
    </header>
  );
}
