"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MoreVertical } from "lucide-react";
import type { DeliveryStation, District } from "@/lib/types";
import { DISTRICTS } from "@/lib/districts";

const fieldClass =
  "w-full rounded-xl border border-indigo-950/15 bg-white px-3 py-2 text-sm text-indigo-950 outline-none focus:border-gold-500";

export default function DashboardDepotsPage() {
  const [rows, setRows] = useState<DeliveryStation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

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
      throw new Error(body?.error ?? "Could not update depot");
    }
    await load();
  };

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="eyebrow text-gold-600">Fulfilment</p>
          <h1 className="mt-3 font-display text-3xl text-indigo-950">Delivery stations</h1>
          <p className="mt-1 text-sm text-indigo-950/50">
            {loading ? "Loading…" : `${rows.length} depots`} — copy changes without a deploy
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="shrink-0 rounded-full bg-indigo-950 px-4 py-2.5 text-sm font-medium text-ivory"
        >
          Add depot
        </button>
      </div>
      {error && <p className="mt-4 text-sm text-rust">{error}</p>}

      <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((s) => (
          <DepotCard
            key={s.id}
            station={s}
            onSave={async (next) => {
              try {
                await saveRow(next);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Could not update depot");
                throw err;
              }
            }}
          />
        ))}
      </div>

      {adding && (
        <AddDepotModal
          existing={rows}
          onClose={() => setAdding(false)}
          onCreated={async () => {
            setAdding(false);
            await load();
          }}
          onError={setError}
        />
      )}
    </div>
  );
}

function DepotCard({
  station,
  onSave,
}: {
  station: DeliveryStation;
  onSave: (s: DeliveryStation) => Promise<void>;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [address, setAddress] = useState(station.address);
  const [mapsUrl, setMapsUrl] = useState(station.mapsUrl);
  const [phone, setPhone] = useState(station.phone);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAddress(station.address);
    setMapsUrl(station.mapsUrl);
    setPhone(station.phone);
    setEditing(false);
  }, [station]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [menuOpen]);

  const cancel = () => {
    setAddress(station.address);
    setMapsUrl(station.mapsUrl);
    setPhone(station.phone);
    setEditing(false);
  };

  return (
    <div className="relative rounded-2xl border border-indigo-950/10 bg-white p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-lg text-indigo-950">{station.district}</p>
          {editing && (
            <p className="mt-1 text-xs text-indigo-950/40">District cannot change (orders already point at this depot).</p>
          )}
        </div>
        {!editing && (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              aria-label={`Actions for ${station.district}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
              className="rounded-full p-1.5 text-indigo-950/40 hover:bg-indigo-950/5 hover:text-indigo-950"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 z-10 mt-1 min-w-[8rem] rounded-xl border border-indigo-950/10 bg-white py-1 shadow-plinth"
              >
                <button
                  type="button"
                  role="menuitem"
                  className="w-full px-3 py-2 text-left text-sm text-indigo-950 hover:bg-indigo-950/5"
                  onClick={() => {
                    setMenuOpen(false);
                    setEditing(true);
                  }}
                >
                  Edit
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {editing ? (
        <div className="mt-4 grid gap-3">
          <label className="text-xs text-indigo-950/50">
            Address
            <input className={`${fieldClass} mt-1`} value={address} onChange={(e) => setAddress(e.target.value)} />
          </label>
          <label className="text-xs text-indigo-950/50">
            Google Maps URL
            <input className={`${fieldClass} mt-1`} value={mapsUrl} onChange={(e) => setMapsUrl(e.target.value)} />
          </label>
          <label className="text-xs text-indigo-950/50">
            Phone
            <input className={`${fieldClass} mt-1`} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <div className="mt-1 flex justify-end gap-3">
            <button type="button" onClick={cancel} className="text-sm text-indigo-950/50">
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await onSave({ ...station, address, mapsUrl, phone });
                  setEditing(false);
                } finally {
                  setSaving(false);
                }
              }}
              className="rounded-full bg-indigo-950 px-4 py-2 text-sm font-medium text-ivory disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      ) : (
        <dl className="mt-4 space-y-3 text-sm">
          <div>
            <dt className="text-xs text-indigo-950/40">Address</dt>
            <dd className="mt-0.5 text-indigo-950">{station.address}</dd>
          </div>
          <div>
            <dt className="text-xs text-indigo-950/40">Google Maps</dt>
            <dd className="mt-0.5 break-all text-indigo-950">
              <a href={station.mapsUrl} target="_blank" rel="noopener noreferrer" className="text-gold-700 hover:text-gold-600">
                {station.mapsUrl}
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-indigo-950/40">Phone</dt>
            <dd className="mt-0.5 font-mono text-indigo-950">{station.phone}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}

function AddDepotModal({
  existing,
  onClose,
  onCreated,
  onError,
}: {
  existing: DeliveryStation[];
  onClose: () => void;
  onCreated: () => Promise<void>;
  onError: (message: string | null) => void;
}) {
  const taken = new Set(existing.map((s) => s.district));
  const available = DISTRICTS.filter((d) => !taken.has(d));
  const [district, setDistrict] = useState<District>(available[0] ?? DISTRICTS[0]);
  const [address, setAddress] = useState("");
  const [mapsUrl, setMapsUrl] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const create = async () => {
    setSaving(true);
    setLocalError(null);
    onError(null);
    try {
      const res = await fetch("/api/delivery-stations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ district, address, mapsUrl, phone }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(body?.error ?? "Could not create depot");
      await onCreated();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not create depot";
      setLocalError(message);
      onError(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-indigo-950/40 p-4 sm:p-8">
      <div className="w-full max-w-md rounded-2xl bg-ivory p-6 shadow-plinth sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <h2 className="font-display text-2xl text-indigo-950">Add depot</h2>
          <button type="button" onClick={onClose} className="text-sm text-indigo-950/50 hover:text-indigo-950">
            Close
          </button>
        </div>
        {available.length === 0 ? (
          <p className="mt-4 text-sm text-indigo-950/60">All four collection districts already have a station.</p>
        ) : (
          <div className="mt-6 grid gap-3">
            {localError && <p className="text-sm text-rust">{localError}</p>}
            <select className={fieldClass} value={district} onChange={(e) => setDistrict(e.target.value as District)}>
              {available.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <input className={fieldClass} placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
            <input className={fieldClass} placeholder="Google Maps URL" value={mapsUrl} onChange={(e) => setMapsUrl(e.target.value)} />
            <input className={fieldClass} placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <div className="mt-2 flex justify-end gap-3">
              <button type="button" onClick={onClose} className="text-sm text-indigo-950/50">
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void create()}
                className="rounded-full bg-indigo-950 px-5 py-2 text-sm font-medium text-ivory disabled:opacity-60"
              >
                {saving ? "Creating…" : "Create"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
