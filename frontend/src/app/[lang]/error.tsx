"use client";

import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { useText } from "@/i18n/navigation";

/** Shown instead of a page that crashed. The header and footer keep working. */
export default function ErrorPage({ retry }: { retry: () => void }) {
  const text = useText();
  return (
    <div className="space-y-4">
      <h1 className="page-title">{text.crash.heading}</h1>
      <Notice kind="error">{text.crash.text}</Notice>
      <Button onClick={() => retry()}>{text.common.tryAgain}</Button>
    </div>
  );
}
