"use client";

import { useCallback, useEffect, useState } from "react";

type CategoryRow = { id: string; name: string; slug: string };

const fieldClass =
  "w-full rounded-xl border border-indigo-950/15 bg-white px-3 py-2 text-sm text-indigo-950 outline-none focus:border-gold-500";

export default function DashboardCategoriesPage() {
  const [rows, setRows] = useState<CategoryRow[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [editing, setEditing] = useState<CategoryRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await fetch("/api/categories");
    const body = (await res.json().catch(() => null)) as CategoryRow[] | { error?: string } | null;
    if (!res.ok || !Array.isArray(body)) {
      throw new Error(!Array.isArray(body) ? body?.error ?? "Could not load categories" : "Could not load categories");
    }
    setRows(body);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await load();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load categories");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const save = async () => {
    setError(null);
    const payload = editing ? { name: editing.name, slug: editing.slug } : { name, slug };
    const res = await fetch(editing ? `/api/categories/${editing.id}` : "/api/categories", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) {
      setError(body?.error ?? "Could not save category");
      return;
    }
    setName("");
    setSlug("");
    setEditing(null);
    await load();
  };

  const remove = async (id: string) => {
    setError(null);
    const res = await fetch(`/api/categories/${id}`, { method: "DELETE" });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) {
      setError(body?.error ?? "Could not delete category");
      return;
    }
    await load();
  };

  return (
    <div className="px-8 py-10">
      <p className="eyebrow text-gold-600">Taxonomy</p>
      <h1 className="mt-3 font-display text-3xl text-indigo-950">Categories</h1>
      <p className="mt-1 text-sm text-indigo-950/50">{loading ? "Loading…" : `${rows.length} categories`}</p>
      {error && <p className="mt-4 text-sm text-rust">{error}</p>}

      <div className="mt-8 max-w-xl space-y-3 rounded-2xl border border-indigo-950/10 bg-white p-6">
        <p className="text-sm font-medium text-indigo-950">{editing ? "Edit category" : "New category"}</p>
        <input
          className={fieldClass}
          placeholder="Name"
          value={editing ? editing.name : name}
          onChange={(e) => (editing ? setEditing({ ...editing, name: e.target.value }) : setName(e.target.value))}
        />
        <input
          className={fieldClass}
          placeholder="Slug"
          value={editing ? editing.slug : slug}
          onChange={(e) => (editing ? setEditing({ ...editing, slug: e.target.value }) : setSlug(e.target.value))}
        />
        <div className="flex gap-3">
          <button type="button" onClick={() => void save()} className="rounded-full bg-indigo-950 px-4 py-2 text-sm text-ivory">
            Save
          </button>
          {editing && (
            <button type="button" onClick={() => setEditing(null)} className="text-sm text-indigo-950/50">
              Cancel
            </button>
          )}
        </div>
      </div>

      <div className="mt-8 overflow-hidden rounded-2xl border border-indigo-950/10 bg-white">
        {rows.map((c) => (
          <div key={c.id} className="flex items-center justify-between border-b border-indigo-950/5 px-6 py-4 last:border-0">
            <div>
              <p className="text-indigo-950">{c.name}</p>
              <p className="font-mono text-xs text-indigo-950/40">{c.slug}</p>
            </div>
            <div className="flex gap-4 text-sm">
              <button type="button" className="text-gold-700" onClick={() => setEditing(c)}>
                Edit
              </button>
              <button type="button" className="text-rust" onClick={() => void remove(c.id)}>
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
