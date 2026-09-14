"use client";

import { useCallback, useEffect, useState } from "react";
import type { DeliveryStation } from "@/lib/types";
import { DISTRICTS } from "@/lib/districts";

const fieldClass =
  "w-full rounded-xl border border-indigo-950/15 bg-white px-3 py-2 text-sm text-indigo-950 outline-none focus:border-gold-500";

export default function DashboardDepotsPage() {
  const [rows, setRows] = useState<DeliveryStation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState({ district: DISTRICTS[0], address: "", leadTime: "", phone: "" });

  const load = useCallback(async () => {
    const res = await fetch("/api/delivery-stations");
    const body = (await res.json().catch(() => null)) as DeliveryStation[] | { error?: string } | null;
    if (!res.ok || !Array.isArray(body)) {
      throw new Error(!Array.isArray(body) ? body?.error ?? "Could not load depots" : "Could not load depots");
    }
    setRows(body);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await load();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load depots");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const saveRow = async (station: DeliveryStation) => {
    setError(null);
    const res = await fetch("/api/delivery-stations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(station),
    });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) {
      setError(body?.error ?? "Could not update depot");
      return;
    }
    await load();
  };

  const create = async () => {
    setError(null);
    const res = await fetch("/api/delivery-stations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) {
      setError(body?.error ?? "Could not create depot");
      return;
    }
    setDraft({ district: DISTRICTS[0], address: "", leadTime: "", phone: "" });
    await load();
  };

  return (
    <div className="px-8 py-10">
      <p className="eyebrow text-gold-600">Fulfilment</p>
      <h1 className="mt-3 font-display text-3xl text-indigo-950">Delivery stations</h1>
      <p className="mt-1 text-sm text-indigo-950/50">{loading ? "Loading…" : `${rows.length} depots`} — copy changes without a deploy</p>
      {error && <p className="mt-4 text-sm text-rust">{error}</p>}

      <div className="mt-8 space-y-6">
        {rows.map((s) => (
          <DepotForm key={s.id} station={s} onSave={saveRow} />
        ))}
      </div>

      <div className="mt-10 max-w-xl rounded-2xl border border-indigo-950/10 bg-white p-6">
        <p className="text-sm font-medium text-indigo-950">Add depot</p>
        <div className="mt-3 grid gap-3">
          <select className={fieldClass} value={draft.district} onChange={(e) => setDraft({ ...draft, district: e.target.value as (typeof DISTRICTS)[number] })}>
            {DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <input className={fieldClass} placeholder="Address" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />
          <input className={fieldClass} placeholder="Lead time" value={draft.leadTime} onChange={(e) => setDraft({ ...draft, leadTime: e.target.value })} />
          <input className={fieldClass} placeholder="Phone" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
          <button type="button" onClick={() => void create()} className="rounded-full bg-indigo-950 px-4 py-2 text-sm text-ivory">
            Create
          </button>
        </div>
      </div>
    </div>
  );
}

function DepotForm({ station, onSave }: { station: DeliveryStation; onSave: (s: DeliveryStation) => Promise<void> }) {
  const [address, setAddress] = useState(station.address);
  const [leadTime, setLeadTime] = useState(station.leadTime);
  const [phone, setPhone] = useState(station.phone);

  useEffect(() => {
    setAddress(station.address);
    setLeadTime(station.leadTime);
    setPhone(station.phone);
  }, [station]);

  return (
    <div className="max-w-xl rounded-2xl border border-indigo-950/10 bg-white p-6">
      <p className="font-display text-lg text-indigo-950">{station.district}</p>
      <p className="text-xs text-indigo-950/40">District cannot change (orders already point at this depot).</p>
      <div className="mt-4 grid gap-3">
        <input className={fieldClass} value={address} onChange={(e) => setAddress(e.target.value)} />
        <input className={fieldClass} value={leadTime} onChange={(e) => setLeadTime(e.target.value)} />
        <input className={fieldClass} value={phone} onChange={(e) => setPhone(e.target.value)} />
        <button
          type="button"
          onClick={() => void onSave({ ...station, address, leadTime, phone })}
          className="w-fit rounded-full bg-indigo-950 px-4 py-2 text-sm text-ivory"
        >
          Save
        </button>
      </div>
    </div>
  );
}
