"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BatoLogo } from "@/components/brand/BatoLogo";

// Only pages that exist. Explore routes and saved journeys join in Phase 6.
const links = [
  { href: "/", label: "Journeys", active: (path: string) => path === "/" || path === "/journeys" },
  { href: "/status", label: "Status", active: (path: string) => path === "/status" },
];

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
        <Link href="/" aria-label="Bato home" className="rounded-lg focus-visible:outline-2 focus-visible:outline-primary">
          <BatoLogo size={36} />
        </Link>
        <nav aria-label="Main">
          <ul className="flex gap-1">
            {links.map(({ href, label, active }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active(pathname) ? "page" : undefined}
                  className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-muted hover:bg-mint hover:text-primary focus-visible:outline-2 focus-visible:outline-primary aria-[current=page]:text-primary aria-[current=page]:underline aria-[current=page]:decoration-accent aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
