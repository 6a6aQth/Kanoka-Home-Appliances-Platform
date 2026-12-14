"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { formatMWK } from "@/lib/format";
import BrandLoader from "@/components/ui/BrandLoader";
import { GooeyInput } from "@/components/ui/gooey-input";

type PaymentRow = {
  id: string;
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  customerName: string | null;
  method: string;
  mobile: string | null;
  amount: number;
  status: string;
  ids: { ref?: string; trace?: string; receipt?: string } | null;
  bankDetails: {
    ours?: { bank?: string; name?: string; number?: string };
    payer?: { bank?: string; name?: string; number?: string };
    bank?: string;
    name?: string;
    number?: string;
    payer_bank?: string;
    payer_account_name?: string;
    payer_account_number?: string;
  } | null;
  feeMwk: number | null;
  note: string | null;
  lastVerifiedAt: string | null;
  finalizedAt: string | null;
  createdAt: string;
};

function todayBlantyre(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Blantyre",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function statusPillClass(status: string): string {
  if (status === "success") return "bg-moss/15 text-moss";
  if (status === "failed") return "bg-rust/15 text-rust";
  if (status === "review") return "bg-gold-400/25 text-indigo-950";
  if (status === "expired") return "bg-indigo-950/10 text-indigo-950/70";
  return "bg-gold-400/15 text-gold-700";
}

export default function DashboardPaymentsPage() {
  const [date, setDate] = useState(todayBlantyre);
  const [query, setQuery] = useState("");
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [counts, setCounts] = useState({ review_orders: 0, failed_orders: 0, open_payments: 0 });
  const [loading, setLoading] = useState(true);
  const [sweeping, setSweeping] = useState(false);
  const [sweepMsg, setSweepMsg] = useState<string | null>(null);
  const [inspectingId, setInspectingId] = useState<string | null>(null);
  const [rawModal, setRawModal] = useState<{ chargeId: string; paychangu: unknown } | null>(null);

  const load = useCallback(async (qVal: string, dateVal: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (qVal.trim()) params.set("q", qVal.trim());
      else params.set("date", dateVal);
      const res = await fetch(`/api/admin/payments?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      setPayments(data.payments ?? []);
      if (data.counts) setCounts(data.counts);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load(query, date);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, date, load]);

  const handleSweep = async () => {
    setSweeping(true);
    setSweepMsg(null);
    try {
      const res = await fetch("/api/admin/payments/sweep", { method: "POST" });
      const data = await res.json();
      setSweepMsg(`Sweep checked ${data.checked ?? 0} open charges.`);
      await load(query, date);
    } catch {
      setSweepMsg("Sweep failed.");
    } finally {
      setSweeping(false);
      setTimeout(() => setSweepMsg(null), 5000);
    }
  };

  const handleInspect = async (chargeId: string) => {
    setInspectingId(chargeId);
    try {
      const res = await fetch(`/api/admin/payments/${encodeURIComponent(chargeId)}`, {
        method: "POST",
      });
      const data = await res.json();
      setRawModal({ chargeId, paychangu: data.paychangu });
      await load(query, date);
    } finally {
      setInspectingId(null);
    }
  };

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow text-gold-600">Paychangu Direct Charge</p>
          <h1 className="mt-3 font-display text-3xl text-indigo-950">Payments</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-full border border-indigo-950/15 bg-white px-4 py-2 text-xs text-indigo-950"
          />
          <GooeyInput
            placeholder="Order, charge ID, mobile, ref..."
            value={query}
            onValueChange={setQuery}
            expandedWidth={220}
          />
          <button
            type="button"
            onClick={() => void handleSweep()}
            disabled={sweeping}
            className="rounded-full border border-indigo-950/15 bg-white px-4 py-2 text-xs font-medium text-indigo-950 hover:bg-stone-150 disabled:opacity-50"
          >
            {sweeping ? "Sweeping..." : "Sweep open payments"}
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
        <Link
          href="/dashboard/orders"
          className="rounded-full bg-gold-400/20 px-3 py-1 font-medium text-indigo-950 hover:bg-gold-400/30"
        >
          Review orders: {counts.review_orders}
        </Link>
        <span className="rounded-full bg-rust/10 px-3 py-1 font-medium text-rust">
          Failed orders: {counts.failed_orders}
        </span>
        <span className="rounded-full bg-indigo-950/5 px-3 py-1 text-indigo-950/70">
          Open charges: {counts.open_payments}
        </span>
        {sweepMsg && <span className="font-medium text-gold-600">{sweepMsg}</span>}
      </div>

      <div className="mt-8 overflow-x-auto rounded-2xl border border-indigo-950/10 bg-white">
        {loading ? (
          <div className="p-10">
            <BrandLoader compact label="Loading payments" />
          </div>
        ) : payments.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-indigo-950/50">
            {query.trim() ? "No payments match that lookup." : `No payments recorded on ${date} (Africa/Blantyre).`}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-indigo-950/10 text-left text-xs text-indigo-950/40">
                <th className="px-5 py-3.5 font-medium">Order / Charge</th>
                <th className="px-5 py-3.5 font-medium">Customer</th>
                <th className="px-5 py-3.5 font-medium">Method</th>
                <th className="px-5 py-3.5 font-medium">Amount</th>
                <th className="px-5 py-3.5 font-medium">Status</th>
                <th className="px-5 py-3.5 font-medium">Time (Blantyre)</th>
                <th className="px-5 py-3.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-indigo-950/5">
              {payments.map((p) => {
                const payerName = p.bankDetails?.payer?.name ?? p.bankDetails?.payer_account_name;
                const payerNumber = p.bankDetails?.payer?.number ?? p.bankDetails?.payer_account_number;
                return (
                  <tr key={p.id} className="hover:bg-ivory/50">
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-xs font-semibold text-indigo-950">{p.orderNumber}</p>
                      <p className="font-mono text-[0.7rem] text-indigo-950/50">{p.id}</p>
                      {p.ids?.ref && (
                        <p className="font-mono text-[0.65rem] text-indigo-950/40">Ref: {p.ids.ref}</p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-indigo-950">{p.customerName ?? "—"}</p>
                      {p.mobile && <p className="font-mono text-xs text-indigo-950/50">{p.mobile}</p>}
                      {payerName && (
                        <p className="text-[0.7rem] text-indigo-950/60">
                          Payer: {payerName} {payerNumber ? `(${payerNumber})` : ""}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs uppercase tracking-wide text-indigo-950/70">
                      {p.method.replace("_", " ")}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-indigo-950">{formatMWK(p.amount)}</p>
                      {p.feeMwk != null && (
                        <p className="font-mono text-[0.7rem] text-indigo-950/45">Fee: {formatMWK(p.feeMwk)}</p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-[0.7rem] font-medium ${statusPillClass(p.status)}`}>
                        {p.status}
                      </span>
                      <p className="mt-1 text-[0.68rem] text-indigo-950/50">Order: {p.orderStatus}</p>
                      {p.note && <p className="mt-0.5 max-w-[220px] truncate text-[0.68rem] text-rust" title={p.note}>{p.note}</p>}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-indigo-950/60">
                      {new Date(p.createdAt).toLocaleString("en-GB", { timeZone: "Africa/Blantyre" })}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={inspectingId === p.id}
                        onClick={() => void handleInspect(p.id)}
                        className="rounded-full border border-indigo-950/15 px-3 py-1.5 text-xs font-medium text-indigo-950 hover:bg-stone-150 disabled:opacity-50"
                      >
                        {inspectingId === p.id ? "Checking..." : "Check Paychangu"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {rawModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-indigo-950/40 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="eyebrow text-gold-600">Paychangu record</p>
                <p className="mt-1 font-mono text-sm text-indigo-950">{rawModal.chargeId}</p>
              </div>
              <button
                type="button"
                onClick={() => setRawModal(null)}
                className="rounded-full border border-indigo-950/15 px-3 py-1 text-xs text-indigo-950"
              >
                Close
              </button>
            </div>
            <pre className="mt-4 overflow-x-auto rounded-xl bg-stone-150/60 p-4 font-mono text-xs text-indigo-950">
              {JSON.stringify(rawModal.paychangu, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
