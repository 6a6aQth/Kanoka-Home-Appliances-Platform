"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { DISTRICTS } from "@/lib/districts";
import { useAuth } from "@/context/AuthContext";
import { Button as StatefulButton } from "@/components/ui/stateful-button";

export default function DistrictPrompt() {
  const pathname = usePathname();
  const { user, isPending, profileReady, refreshProfile } = useAuth();
  const [district, setDistrict] = useState(DISTRICTS[0]);
  const [error, setError] = useState<string | null>(null);

  if (pathname?.startsWith("/dashboard") || isPending || !profileReady || !user || user.district) return null;

  const save = async () => {
    setError(null);
    const res = await fetch("/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ district }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      const message = data.error ?? "Could not save district";
      setError(message);
      throw new Error(message);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-indigo-950/50 px-6">
      <form onSubmit={(e) => e.preventDefault()} className="w-full max-w-md rounded-3xl bg-ivory p-8 shadow-xl">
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
        <StatefulButton
          type="submit"
          className="mt-6 w-full bg-indigo-950 py-4 text-sm font-medium text-ivory hover:bg-indigo-900"
          onClick={() => save()}
          onComplete={() => {
            window.setTimeout(() => {
              void refreshProfile();
            }, 600);
          }}
        >
          Save district
        </StatefulButton>
      </form>
    </div>
  );
}
