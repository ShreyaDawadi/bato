"use client";

import { Link } from "@/i18n/navigation";

/** A sentence from the dictionary with a link in it: "{before} [link]{after}". */
export function LinkedText({
  parts,
  href,
  className = "link",
}: {
  parts: { before: string; link: string; after: string };
  href: string;
  className?: string;
}) {
  return (
    <>
      {parts.before}{" "}
      <Link href={href} className={className}>
        {parts.link}
      </Link>
      {parts.after}
    </>
  );
}
