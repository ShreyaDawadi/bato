"use client";

import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

/** Shown instead of a page that crashed. The header and footer keep working. */
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <div className="space-y-4">
      <h1 className="page-title">Something went wrong</h1>
      <Notice kind="error">This page could not be shown. Please try again.</Notice>
      <Button onClick={() => retry()}>Try again</Button>
    </div>
  );
}
