"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { DISTRICTS } from "@/lib/districts";
import { useAuth } from "@/context/AuthContext";

export default function DistrictPrompt() {
  const pathname = usePathname();
  const { user, isPending, profileReady, refreshProfile } = useAuth();
  const [district, setDistrict] = useState(DISTRICTS[0]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (pathname?.startsWith("/dashboard") || isPending || !profileReady || !user || user.district) return null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ district }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not save district");
        return;
      }
      await refreshProfile();
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-indigo-950/50 px-6">
      <form onSubmit={save} className="w-full max-w-md rounded-3xl bg-ivory p-8 shadow-xl">
        <h2 className="font-display text-2xl text-indigo-950">Choose your collection district</h2>
        <p className="mt-2 text-sm text-indigo-950/50">
          Needed so we know which station you collect from. You can only do this once from here.
        </p>
        <select
          value={district}
          onChange={(e) => setDistrict(e.target.value as (typeof DISTRICTS)[number])}
          className="mt-6 w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm text-indigo-950 outline-none focus:border-gold-500"
        >
          {DISTRICTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        {error && <p className="mt-3 text-sm text-rust">{error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="mt-6 w-full rounded-full bg-indigo-950 py-4 text-sm font-medium text-ivory hover:bg-indigo-900 disabled:opacity-60"
        >
          {pending ? "Saving" : "Save district"}
        </button>
      </form>
    </div>
  );
}
