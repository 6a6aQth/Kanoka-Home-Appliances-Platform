"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { CustomerListRow } from "@/lib/customers";
import { TableLoadingRow } from "@/components/ui/BrandLoader";

export default function DashboardCustomersPage() {
  const [rows, setRows] = useState<CustomerListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/customers");
        const body = (await res.json().catch(() => null)) as { customers?: CustomerListRow[]; error?: string } | null;
        if (!res.ok) throw new Error(body?.error ?? "Could not load customers");
        if (!cancelled) setRows(body?.customers ?? []);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load customers");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <p className="eyebrow text-gold-600">Accounts</p>
      <h1 className="mt-3 font-display text-3xl text-indigo-950">Customers</h1>
      {!loading && (
        <p className="mt-1 text-sm text-indigo-950/50">
          {rows.length} customer{rows.length === 1 ? "" : "s"}
        </p>
      )}
      {error && <p className="mt-4 text-sm text-rust">{error}</p>}

      <div className="mt-8 overflow-x-auto rounded-2xl border border-indigo-950/10 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-indigo-950/10 text-left text-xs text-indigo-950/40">
              <th className="px-6 py-4 font-medium">Name</th>
              <th className="px-6 py-4 font-medium">Email</th>
              <th className="px-6 py-4 font-medium">District</th>
              <th className="px-6 py-4 font-medium">Joined</th>
              <th className="px-6 py-4 font-medium" />
            </tr>
          </thead>
          <tbody>
            {loading && <TableLoadingRow colSpan={5} />}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-indigo-950/50">
                  No customer accounts yet.
                </td>
              </tr>
            )}
            {!loading && rows.map((row) => (
              <tr key={row.id} className="border-b border-indigo-950/5 last:border-0">
                <td className="px-6 py-4 text-indigo-950">{row.name}</td>
                <td className="px-6 py-4 text-indigo-950/70">{row.email}</td>
                <td className="px-6 py-4 text-indigo-950/60">{row.district ?? "—"}</td>
                <td className="px-6 py-4 text-indigo-950/50">{new Date(row.createdAt).toLocaleDateString("en-GB")}</td>
                <td className="px-6 py-4 text-right">
                  <Link href={`/dashboard/customers/${row.id}`} className="text-sm font-medium text-gold-600 hover:text-gold-500">
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
