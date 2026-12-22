"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useText } from "@/i18n/navigation";
import type { Text } from "@/i18n/text";

/** Only for a built website: in development the pages change all the time. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Without it, Bato simply needs a connection.
      });
    }
  }, []);
  return null;
}

function subscribe(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

/** True when the device says it has no connection. Assumes online on the server. */
export const useOffline = () => useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);

export function OfflineNotice() {
  const offline = useOffline();
  const text = useText();
  if (!offline) return null;
  return (
    <p role="status" className="border-b border-warning/50 bg-warning/10 px-4 py-2 text-center text-sm text-text">
      {text.offline.notice}
    </p>
  );
}

/** "Offline copy from 22 Dec, 10:30" for an answer the service worker kept. */
export function savedText(text: Text, savedAt: string) {
  const when = new Date(savedAt).toLocaleString(text.locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return text.offline.copyFrom(when);
}

/** Forgets the stored answers, for example after logging out. */
export async function forgetOfflineData() {
  try {
    await caches.delete("bato-data");
  } catch {
    // Not available (no service worker support): nothing was stored.
  }
}
