"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";
import { DISTRICTS } from "@/lib/districts";
import BrandLoader from "@/components/ui/BrandLoader";

export default function AccountAddressPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isPending, profileReady, refreshProfile } = useAuth();
  const [district, setDistrict] = useState<(typeof DISTRICTS)[number]>(DISTRICTS[0]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (isPending || user) return;
    router.replace(loginHref(pathname));
  }, [isPending, user, router, pathname]);

  useEffect(() => {
    if (user?.district && (DISTRICTS as readonly string[]).includes(user.district)) {
      setDistrict(user.district as (typeof DISTRICTS)[number]);
    }
  }, [user?.district]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    setSaved(false);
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
      setSaved(true);
    } finally {
      setPending(false);
    }
  };

  if (isPending || !user || !profileReady) {
    return <BrandLoader label="Loading address" />;
  }

  return (
    <div className="mx-auto max-w-xl px-6 py-14 lg:px-10">
      <Link href="/account" className="inline-flex items-center gap-2 text-sm text-indigo-950/60 hover:text-gold-600">
        <ArrowLeft className="h-4 w-4" /> Your account
      </Link>
      <p className="mt-8 eyebrow text-gold-600">Address</p>
      <h1 className="mt-3 font-display text-4xl text-indigo-950">Your address</h1>
      <p className="mt-3 text-sm text-indigo-950/60">
        Choose the station you collect from. Kanoka does not store a street address. Collection at that station has no delivery fee.
      </p>

      <form onSubmit={(e) => void save(e)} className="mt-8 rounded-2xl border border-indigo-950/10 bg-white p-6">
        <label htmlFor="account-district" className="block text-xs text-indigo-950/50">
          Delivery district
        </label>
        <select
          id="account-district"
          value={district}
          onChange={(e) => {
            setDistrict(e.target.value as (typeof DISTRICTS)[number]);
            setSaved(false);
          }}
          className="mt-2 w-full rounded-full border border-indigo-950/15 bg-ivory px-4 py-3 text-sm text-indigo-950 outline-none focus:border-gold-500"
        >
          {DISTRICTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        {user.district ? (
          <p className="mt-3 text-sm text-indigo-950/55">Current district: {user.district}</p>
        ) : (
          <p className="mt-3 text-sm text-indigo-950/55">No district saved yet. Checkout needs one.</p>
        )}
        {error && <p className="mt-3 text-sm text-rust">{error}</p>}
        {saved && <p className="mt-3 text-sm text-moss">District saved.</p>}
        <button
          type="submit"
          disabled={pending}
          className="mt-6 rounded-full bg-indigo-950 px-6 py-3 text-sm font-medium text-ivory hover:bg-indigo-900 disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save district"}
        </button>
      </form>
    </div>
  );
}
