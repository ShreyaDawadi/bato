"use client";

import { useEffect, useSyncExternalStore } from "react";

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
  if (!offline) return null;
  return (
    <p role="status" className="border-b border-warning/50 bg-warning/10 px-4 py-2 text-center text-sm text-text">
      You are offline. Journeys you saved or opened before still work, but buses may have changed since.
    </p>
  );
}

/** "Saved on this device on 22 Dec, 10:30" for an answer the service worker kept. */
export function savedText(savedAt: string) {
  const when = new Date(savedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return `Offline copy from ${when}. Buses may have changed since.`;
}

/** Forgets the stored answers, for example after logging out. */
export async function forgetOfflineData() {
  try {
    await caches.delete("bato-data");
  } catch {
    // Not available (no service worker support): nothing was stored.
  }
}
