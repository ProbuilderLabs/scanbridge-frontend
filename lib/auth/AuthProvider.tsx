"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { api } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/http";
import { keys } from "@/lib/api/keys";
import type { Session } from "@/lib/api/schemas";
import { clearSession, loadSession, saveSession } from "./session-store";

interface AuthState {
  /** "loading" until the saved session has been read on the client. */
  status: "loading" | "signed-out" | "signed-in";
  session: Session | null;
  setSession(session: Session): void;
  signOut(): void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setState] = useState<Session | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setState(loadSession());
    setLoaded(true);
  }, []);

  // Sign out when the token runs out, even if the tab stays open.
  useEffect(() => {
    if (!session) return;
    const ms = session.expiresAt.getTime() - Date.now();
    const timer = setTimeout(() => setState(null), Math.max(ms, 0));
    return () => clearTimeout(timer);
  }, [session]);

  const setSession = useCallback((next: Session) => {
    saveSession(next);
    setState(next);
  }, []);

  const signOut = useCallback(() => {
    clearSession();
    setState(null);
    queryClient.removeQueries({ queryKey: ["me"] });
  }, [queryClient]);

  const value = useMemo<AuthState>(
    () => ({
      status: !loaded ? "loading" : session ? "signed-in" : "signed-out",
      session,
      setSession,
      signOut,
    }),
    [loaded, session, setSession, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth needs AuthProvider");
  return auth;
}

/** The signed in account's onchain records. A rejected token signs out. */
export function useMe() {
  const { session, signOut } = useAuth();
  const query = useQuery({
    queryKey: keys.me(session?.account ?? null),
    queryFn: ({ signal }) => api.me(session?.token ?? "", signal),
    enabled: Boolean(session),
  });
  useEffect(() => {
    if (query.error instanceof ApiError && query.error.status === 401) signOut();
  }, [query.error, signOut]);
  return query;
}
