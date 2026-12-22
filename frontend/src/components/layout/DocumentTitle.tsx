"use client";

import { useEffect } from "react";

/**
 * Sets the title of the browser tab. Only for not-found.tsx: below the top level,
 * Next.js does not use its metadata, and exporting metadata from the page that
 * calls notFound() breaks the page in a built website.
 */
export function DocumentTitle({ title }: { title: string }) {
  useEffect(() => {
    document.title = title;
  }, [title]);
  return null;
}
