"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { parseMalawiMobileMoney } from "@/lib/mobile-money-number";
import BrandLoader from "@/components/ui/BrandLoader";

type ChargeState = "form" | "pending" | "success";

export function MobileMoneyForm({
  payLabel,
  fieldId,
  reassurance,
  statusUrlBase = "/api/payments",
  startCharge,
  onSuccess,
  onCancel,
  resumeChargeId,
  disabled = false,
  disabledReason,
  tone = "light",
}: {
  payLabel: string;
  fieldId: string;
  reassurance?: string;
  statusUrlBase?: string;
  startCharge: (input: { mobile: string }) => Promise<{ chargeId: string }>;
  onSuccess?: () => void;
  onCancel?: () => void;
  resumeChargeId?: string | null;
  disabled?: boolean;
  disabledReason?: string;
  /** Navy sits on the cart summary. Light is the default for order pages. */
  tone?: "light" | "navy";
}) {
  const [mobile, setMobile] = useState("");
  const [state, setState] = useState<ChargeState>(resumeChargeId ? "pending" : "form");
  const [chargeId, setChargeId] = useState<string | null>(resumeChargeId ?? null);
  const [error, setError] = useState<string | null>(null);
  const onSuccessRef = useRef(onSuccess);
  const startChargeRef = useRef(startCharge);
  onSuccessRef.current = onSuccess;
  startChargeRef.current = startCharge;

  const navy = tone === "navy";
  const parsed = parseMalawiMobileMoney(mobile);
  const digits = mobile.replace(/\D/g, "");
  const invalid = digits.length >= 9 && !parsed;

  const handlePay = useCallback(async () => {
    const number = parseMalawiMobileMoney(mobile);
    if (!number) {
      setError("Invalid Mobile Money Number");
      return;
    }
    setError(null);
    setChargeId(null);
    setState("pending");
    try {
      const started = await startChargeRef.current({ mobile: number.mobile });
      if (!started.chargeId) throw new Error("Could not start the payment.");
      setChargeId(started.chargeId);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong. Please try again.";
      if (message.toLowerCase().includes("already paid")) {
        setState("success");
        onSuccessRef.current?.();
        return;
      }
      setError(message);
      setState("form");
    }
  }, [mobile]);

  useEffect(() => {
    if (state !== "pending" || !chargeId) return;
    let stopped = false;

    const poll = async () => {
      if (stopped) return;
      try {
        const res = await fetch(`${statusUrlBase}/${chargeId}/status`);
        if (!res.ok) return;
        const data = (await res.json()) as { status?: string };
        if (stopped) return;
        if (data.status === "success") {
          stopped = true;
          setState("success");
          onSuccessRef.current?.();
        } else if (data.status === "failed") {
          stopped = true;
          setError("Payment didn't go through");
          setState("form");
        } else if (data.status === "refused") {
          stopped = true;
          setError("Contact Kanoka before trying again");
          setState("form");
        }
      } catch {
        /* the sweep still records a charge if this tab misses it */
      }
    };

    void poll();
    const interval = setInterval(() => void poll(), 4000);
    return () => {
      stopped = true;
      clearInterval(interval);
    };
  }, [state, chargeId, statusUrlBase]);

  return (
    <div className="mt-6">
      {reassurance && state !== "success" && (
        <p className={`font-display text-lg ${navy ? "text-gold-300" : "text-indigo-950"}`}>{reassurance}</p>
      )}
      {state === "pending" && !chargeId && (
        <BrandLoader compact label="Starting payment" />
      )}
      {state === "pending" && chargeId && (
        <div className={`rounded-2xl bg-ivory/70 p-4 text-center ${reassurance ? "mt-4" : ""}`}>
          <BrandLoader compact label="Check your phone" />
          {mobile && <p className="text-sm text-indigo-950/60">{mobile}</p>}
        </div>
      )}

      {state === "success" && (
        <div className="rounded-2xl bg-ivory/70 p-4 text-center">
          <CheckCircle2 className="mx-auto h-6 w-6 text-moss" />
          <p className="mt-3 font-display text-lg text-indigo-950">Payment received</p>
        </div>
      )}

      {state === "form" && (
        <div className={reassurance ? "mt-4" : undefined}>
          <label className={`block text-xs ${navy ? "text-ivory/60" : "text-indigo-950/50"}`} htmlFor={fieldId}>
            Mobile Money Number
          </label>
          <input
            id={fieldId}
            className="mt-2 w-full rounded-full border border-indigo-950/15 bg-ivory px-4 py-3 text-sm text-indigo-950 outline-none focus:border-gold-500"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="088 or 099"
            value={mobile}
            onChange={(e) => {
              setMobile(e.target.value);
              setError(null);
            }}
          />
          {invalid && <p className="mt-3 text-sm text-rust">Invalid Mobile Money Number</p>}
          {error && !invalid && <p className="mt-3 text-sm text-rust">{error}</p>}
          {disabled && disabledReason && <p className="mt-3 text-center text-xs text-rust">{disabledReason}</p>}
          <button
            type="button"
            className={`mt-4 w-full rounded-full py-4 text-sm font-medium tracking-wide disabled:opacity-50 ${
              navy ? "bg-gold-400 text-indigo-950 hover:bg-gold-300" : "bg-indigo-950 text-ivory hover:bg-indigo-900"
            }`}
            disabled={disabled || !parsed}
            onClick={() => void handlePay()}
          >
            {payLabel}
          </button>
        </div>
      )}

      {onCancel && state === "pending" && (
        <button
          type="button"
          className={`mt-3 w-full py-2 text-center text-sm ${navy ? "text-ivory/60 hover:text-ivory" : "text-indigo-950/60 hover:text-indigo-950"}`}
          onClick={onCancel}
        >
          Cancel payment
        </button>
      )}
    </div>
  );
}
