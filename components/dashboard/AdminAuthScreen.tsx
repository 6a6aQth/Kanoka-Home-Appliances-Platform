"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { WovenMarkGlyph } from "@/components/brand/WovenMark";

const MIN = 10;

export default function AdminAuthScreen({ mode }: { mode: "setup" | "login" }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const path = mode === "setup" ? "/api/admin/setup" : "/api/admin/login";
      const body =
        mode === "setup" ? { password, confirmPassword } : { password };
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Something went wrong");
        return;
      }
      router.refresh();
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-1 flex-col items-center justify-center bg-indigo-950 px-6">
      <div className="w-full max-w-md rounded-3xl bg-ivory px-8 py-10">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-950">
            <WovenMarkGlyph className="h-7 w-7" />
          </span>
          <p className="eyebrow mt-6 text-gold-600">Admin</p>
          <h1 className="mt-3 font-display text-3xl text-indigo-950">
            {mode === "setup" ? "Create the admin password" : "Admin sign in"}
          </h1>
          <p className="mt-2 text-sm text-indigo-950/50">
            {mode === "setup"
              ? "This happens once. After this, only this password opens the dashboard."
              : "Password only. This is not a customer account."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">
              Password
            </label>
            <input
              type="password"
              required
              autoComplete={mode === "setup" ? "new-password" : "current-password"}
              minLength={mode === "setup" ? MIN : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm text-indigo-950 outline-none focus:border-gold-500"
            />
          </div>
          {mode === "setup" && (
            <div>
              <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">
                Confirm password
              </label>
              <input
                type="password"
                required
                autoComplete="new-password"
                minLength={MIN}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm text-indigo-950 outline-none focus:border-gold-500"
              />
            </div>
          )}
          {error && <p className="text-sm text-rust">{error}</p>}
          <button
            type="submit"
            disabled={pending}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-indigo-950 py-4 text-sm font-medium tracking-wide text-ivory transition hover:bg-indigo-900 disabled:opacity-60"
          >
            {mode === "setup" ? "Create admin" : "Sign in"} <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
