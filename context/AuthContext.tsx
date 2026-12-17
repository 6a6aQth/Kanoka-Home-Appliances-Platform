"use client";

import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from "react";
import { authClient } from "@/lib/auth/client";

export interface AuthUser {
  name: string;
  email: string;
  district: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  isPending: boolean;
  profileReady: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

type MeResponse = { name: string; email: string; district: string | null };

const AUTH_HINT_KEY = "kanoka_auth_hint";

function readAuthHint(): AuthUser | null {
  try {
    const raw = window.localStorage.getItem(AUTH_HINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (!parsed || typeof parsed.name !== "string") return null;
    return {
      name: parsed.name,
      email: typeof parsed.email === "string" ? parsed.email : "",
      district: typeof parsed.district === "string" ? parsed.district : null,
    };
  } catch {
    return null;
  }
}

function writeAuthHint(user: AuthUser | null) {
  try {
    if (!user) window.localStorage.removeItem(AUTH_HINT_KEY);
    else window.localStorage.setItem(AUTH_HINT_KEY, JSON.stringify(user));
  } catch {}
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const session = authClient.useSession();
  const [profile, setProfile] = useState<AuthUser | null>(null);
  const [hint, setHint] = useState<AuthUser | null>(null);
  const [profileReady, setProfileReady] = useState(false);

  useEffect(() => {
    setHint(readAuthHint());
  }, []);

  const sessionUser = session.data?.user;
  const sessionId = sessionUser?.id;
  const sessionName = sessionUser?.name;
  const sessionEmail = sessionUser?.email;

  const sessionFallback = useMemo<AuthUser | null>(() => {
    if (!sessionId) return null;
    return {
      name: sessionName ?? sessionEmail?.split("@")[0] ?? "Account",
      email: sessionEmail ?? "",
      district: null,
    };
  }, [sessionId, sessionName, sessionEmail]);

  const refreshProfile = async () => {
    if (!sessionUser) {
      setProfile(null);
      setProfileReady(true);
      return;
    }
    const res = await fetch("/api/me");
    if (!res.ok) {
      setProfile(sessionFallback);
      setProfileReady(true);
      return;
    }
    const me = (await res.json()) as MeResponse;
    const nextUser = { name: me.name, email: me.email, district: me.district };
    setProfile(nextUser);
    writeAuthHint(nextUser);
    setProfileReady(true);
  };

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (session.isPending) return;
      if (!sessionUser) {
        setProfile(null);
        setHint(null);
        writeAuthHint(null);
        setProfileReady(true);
        return;
      }
      setProfileReady(false);
      await refreshProfile();
      if (cancelled) return;
    }

    void load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.isPending, sessionId]);

  const signOut = async () => {
    await authClient.signOut();
    setProfile(null);
    setHint(null);
    writeAuthHint(null);
    setProfileReady(true);
  };

  const isPending = session.isPending;
  const user = isPending ? hint : sessionUser ? (profile ?? sessionFallback) : null;

  return (
    <AuthContext.Provider value={{ user, isPending, profileReady, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
