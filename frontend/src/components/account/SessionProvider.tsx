"use client";

/** Knows who is logged in, for every page. Asks the API once, when the site opens. */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { fetchCurrentUser, type User } from "@/lib/api";

type Session = {
  /** undefined: not known yet. null: a guest. */
  user: User | null | undefined;
  setUser: (user: User | null) => void;
};

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    // An answer that arrives after someone logged in must not undo that.
    const setIfUnknown = (found: User | null) =>
      setUser((current) => (current === undefined ? found : current));
    fetchCurrentUser(controller.signal)
      .then(setIfUnknown)
      .catch(() => {
        // Searching works without an account, so a failure here just means "guest".
        if (!controller.signal.aborted) setIfUnknown(null);
      });
    return () => controller.abort();
  }, []);

  return <SessionContext value={{ user, setUser }}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession() needs SessionProvider around it");
  return session;
}
