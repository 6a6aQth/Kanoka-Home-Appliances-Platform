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
    void refreshProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionUser?.id]);

  const signOut = async () => {
    await authClient.signOut();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isPending: session.isPending, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
