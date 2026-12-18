import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/**
 * The token in a link from an email: /verify-email#TOKEN. Browsers do not send
 * the part after "#" to any server, so it stays out of logs.
 * undefined: not known yet. null: the link is not complete.
 */
export function useLinkToken(): string | null | undefined {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => undefined,
  );
  if (hash === undefined) return undefined;
  return /^#[\w-]{43}$/.test(hash) ? hash.slice(1) : null;
}

export const INCOMPLETE_LINK = "This link is not complete. Please open it again from the email.";
