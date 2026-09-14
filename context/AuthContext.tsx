"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { authClient } from "@/lib/auth/client";

export interface AuthUser {
  name: string;
  email: string;
  district: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  isPending: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

type MeResponse = { name: string; email: string; district: string | null };

export function AuthProvider({ children }: { children: ReactNode }) {
  const session = authClient.useSession();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profileReady, setProfileReady] = useState(false);

  const sessionUser = session.data?.user;

  const refreshProfile = async () => {
    if (!sessionUser) {
      setUser(null);
      return;
    }
    const res = await fetch("/api/me");
    if (!res.ok) {
      setUser({
        name: sessionUser.name ?? sessionUser.email?.split("@")[0] ?? "Account",
        email: sessionUser.email ?? "",
        district: null,
      });
      return;
    }
    const me = (await res.json()) as MeResponse;
    setUser({ name: me.name, email: me.email, district: me.district });
  };

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (session.isPending) return;
      if (!sessionUser) {
        setUser(null);
        setProfileReady(true);
        return;
      }
      setProfileReady(false);
      await refreshProfile();
      if (!cancelled) setProfileReady(true);
    }

    void load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.isPending, sessionUser?.id]);

  const signOut = async () => {
    await authClient.signOut();
    setUser(null);
    setProfileReady(true);
  };

  const isPending = session.isPending || Boolean(sessionUser && !profileReady);

  return (
    <AuthContext.Provider value={{ user, isPending, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
