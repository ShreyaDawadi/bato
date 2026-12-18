"use client";

import Link from "next/link";
import { useState } from "react";
import { Notice } from "@/components/ui/Notice";
import type { AdminStop } from "@/lib/api";
import { StopForm } from "./StopForm";

/** The form is emptied after each stop, so several can be added in a row. */
export function NewStop() {
  const [added, setAdded] = useState<AdminStop>();
  return (
    <div>
      <div role="status" className="not-empty:mb-6">
        {added && (
          <Notice kind="info">
            Added <strong>{added.name}</strong>.{" "}
            <Link href={`/admin/stops/${added.id}`} className="font-semibold text-primary underline">
              Edit it
            </Link>{" "}
            or add another stop below.
          </Notice>
        )}
      </div>
      <StopForm stop={null} onSaved={setAdded} />
    </div>
  );
}
