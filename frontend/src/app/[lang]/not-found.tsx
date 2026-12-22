"use client";

import { DocumentTitle } from "@/components/layout/DocumentTitle";
import { Link, useText } from "@/i18n/navigation";

/** A client component: not-found pages get no metadata, so the tab title is set in the browser. */
export default function NotFound() {
  const text = useText();
  return (
    <div className="space-y-4">
      <DocumentTitle title={`${text.notFound.title} · ${text.site.name}`} />
      <h1 className="page-title">{text.notFound.title}</h1>
      <p className="text-muted">{text.notFound.text}</p>
      <div className="flex flex-wrap gap-x-6">
        <Link href="/" className="inline-flex min-h-11 items-center link">
          {text.notFound.search}
        </Link>
        <Link href="/routes" className="inline-flex min-h-11 items-center link">
          {text.notFound.routes}
        </Link>
      </div>
    </div>
  );
}
