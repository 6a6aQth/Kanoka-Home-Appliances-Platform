"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Fraunces, Inter } from "next/font/google";
import styles from "./checkout.module.css";

const display = Fraunces({ subsets: ["latin"], weight: ["600"], variable: "--mc-font-display" });
const body = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--mc-font-body" });

type Operator = { name: string; ref_id: string; short_code: string };
type ChargeState = "form" | "pending" | "success" | "failed" | "refused";

export interface PaychanguCheckoutProps {
  amount: number;
  currency?: string;
  label: string;
  initiateUrl: string;
  statusUrlBase: string;
  embedded?: boolean;
  onSuccess?: () => void;
}

export function PaychanguCheckout({
  amount,
  currency = "MWK",
  label,
  initiateUrl,
  statusUrlBase,
  embedded = false,
  onSuccess,
}: PaychanguCheckoutProps) {
  const [operators, setOperators] = useState<Operator[]>([]);
  const [selectedOperator, setSelectedOperator] = useState<string | null>(null);
  const [mobile, setMobile] = useState("");
  const [state, setState] = useState<ChargeState>("form");
  const [chargeId, setChargeId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  useEffect(() => {
    let cancelled = false;
    fetch("/api/paychangu/operators")
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as { operators?: Operator[]; error?: string } | null;
        if (!res.ok) throw new Error(data?.error ?? "Could not load mobile money providers.");
        return data?.operators ?? [];
      })
      .then((ops) => {
        if (!cancelled) setOperators(ops);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load mobile money providers.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handlePay = useCallback(async () => {
    if (!selectedOperator || !mobile) return;
    setError(null);
    setChargeId(null);
    setState("pending");
    try {
      const res = await fetch(initiateUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile, mobileMoneyOperatorRefId: selectedOperator, amount }),
      });
      const data = (await res.json().catch(() => null)) as { chargeId?: string; error?: string; message?: string } | null;
      if (!res.ok || !data?.chargeId) {
        throw new Error(data?.error ?? data?.message ?? "Could not start the payment.");
      }
      setChargeId(data.chargeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setState("form");
    }
  }, [selectedOperator, mobile, initiateUrl, amount]);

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
          setState("failed");
        } else if (data.status === "refused") {
          stopped = true;
          setState("refused");
        }
      } catch {
        /* keep waiting; the sweep still records a charge the tab misses */
      }
    };

    void poll();
    const interval = setInterval(() => void poll(), 4000);
    return () => {
      stopped = true;
      clearInterval(interval);
    };
  }, [state, chargeId, statusUrlBase]);

  const money = `${currency} ${amount.toLocaleString()}`;

  return (
    <div className={`${styles.wrap} ${embedded ? styles.embedded : ""} ${display.variable} ${body.variable}`}>
      <div className={styles.glow} aria-hidden="true" />
      <div className={styles.card}>
        <div className={styles.amountBlock}>
          <p className={styles.amount}>{money}</p>
          <p className={styles.label}>{label}</p>
        </div>
        <div className={styles.divider} />

        {state === "form" && (
          <div>
            <p className={styles.stepLabel}>Choose your mobile money provider</p>
            <div className={styles.operatorRow}>
              {operators.map((op) => (
                <button
                  key={op.ref_id}
                  type="button"
                  className={`${styles.operatorPill} ${selectedOperator === op.ref_id ? styles.operatorPillActive : ""}`}
                  onClick={() => setSelectedOperator(op.ref_id)}
                >
                  {op.name}
                </button>
              ))}
            </div>
            <label className={styles.fieldLabel} htmlFor="mc-mobile">
              Mobile number
            </label>
            <input
              id="mc-mobile"
              className={styles.input}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="0991 234 567"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
            />
            {error && <p className={styles.error}>{error}</p>}
            <button
              type="button"
              className={styles.payButton}
              disabled={!selectedOperator || !mobile}
              onClick={() => void handlePay()}
            >
              Pay {money}
            </button>
          </div>
        )}

        {state === "pending" && (
          <div className={styles.statusArea}>
            <div className={styles.pulseRing} aria-hidden="true" />
            <p className={styles.statusHeading}>Check your phone</p>
            <p className={styles.statusBody}>
              {chargeId
                ? `Approve the payment prompt sent to ${mobile}.`
                : "Sending the payment prompt to your phone."}
            </p>
          </div>
        )}

        {state === "success" && (
          <div className={styles.statusArea}>
            <div className={styles.checkMark} aria-hidden="true">
              <svg viewBox="0 0 52 52">
                <path d="M14 27l8 8 16-16" />
              </svg>
            </div>
            <p className={styles.statusHeading}>Payment received</p>
            <p className={styles.statusBody}>Thank you — your order is confirmed.</p>
          </div>
        )}

        {state === "failed" && (
          <div className={styles.statusArea}>
            <p className={styles.statusHeading}>Payment didn&apos;t go through</p>
            <p className={styles.statusBody}>No amount was confirmed. You can try again with a new prompt.</p>
            <button type="button" className={styles.retryButton} onClick={() => setState("form")}>
              Try again
            </button>
          </div>
        )}

        {state === "refused" && (
          <div className={styles.statusArea}>
            <p className={styles.statusHeading}>Payment needs a check</p>
            <p className={styles.statusBody}>
              We could not match this payment to the amount due. Contact Kanoka before trying again.
            </p>
          </div>
        )}
      </div>

      <p className={styles.footer}>
        Secured by MidasCreed <span aria-hidden="true">·</span> Powered by Paychangu
      </p>
    </div>
  );
}
