"use client";

/** Knows who is logged in, for every page. Asks the API once, when the site opens. */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { fetchCurrentUser, type User } from "@/lib/api";
import { storeMaxWalk } from "@/lib/walkPreference";

type Session = {
  /** undefined: not known yet, or no connection. null: a guest. */
  user: User | null | undefined;
  /** No connection when the site opened: saved journeys may be on this device. */
  offline: boolean;
  setUser: (user: User | null) => void;
};

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    // An answer that arrives after someone logged in must not undo that.
    const setIfUnknown = (found: User | null) =>
      setUser((current) => (current === undefined ? found : current));
    fetchCurrentUser(controller.signal)
      .then(setIfUnknown)
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        // The device has no connection: who it is stays unknown.
        if (error instanceof TypeError && !navigator.onLine) setOffline(true);
        // Searching works without an account, so any other failure just means "guest".
        else setIfUnknown(null);
      });
    return () => controller.abort();
  }, []);

  // Searches read the walk from this browser; keep it as the account says. Unknown (offline): keep it.
  useEffect(() => {
    if (user !== undefined) storeMaxWalk(user ? user.maxWalkMeters : null);
  }, [user]);

  return <SessionContext value={{ user, setUser, offline }}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession() needs SessionProvider around it");
  return session;
}
