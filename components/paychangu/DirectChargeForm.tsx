"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Copy, Check, Smartphone, Building2 } from "lucide-react";
import { parseMalawiMobileMoney } from "@/lib/mobile-money-number";
import BrandLoader from "@/components/ui/BrandLoader";

type ChargeState = "form" | "pending" | "success" | "review";
type Channel = "mobile" | "bank";

export type StartChargeInput = {
  channel: Channel;
  mobile?: string;
};

export type StartChargeResult = {
  chargeId: string;
  method?: string;
  expiresAt?: string;
  account?: { bank: string; name: string; number: string };
};

export function DirectChargeForm({
  payLabel = "Pay deposit",
  fieldId = "deposit-charge",
  reassurance,
  statusUrlBase = "/api/payments",
  startCharge,
  onSuccess,
  onCancel,
  onRetryNewOrder,
  resumeChargeId,
  disabled = false,
  disabledReason,
  tone = "light",
  orderNumber,
  exactAmountMwk,
}: {
  payLabel?: string;
  fieldId?: string;
  reassurance?: string;
  statusUrlBase?: string;
  startCharge: (input: StartChargeInput) => Promise<StartChargeResult>;
  onSuccess?: () => void;
  onCancel?: () => void;
  onRetryNewOrder?: () => void;
  resumeChargeId?: string | null;
  disabled?: boolean;
  disabledReason?: string;
  /** Navy sits on the cart summary. Light is the default for order pages. */
  tone?: "light" | "navy";
  orderNumber?: string;
  exactAmountMwk?: number;
}) {
  const [channel, setChannel] = useState<Channel>("mobile");
  const [mobile, setMobile] = useState("");
  const [state, setState] = useState<ChargeState>(resumeChargeId ? "pending" : "form");
  const [chargeId, setChargeId] = useState<string | null>(resumeChargeId ?? null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [bankAccount, setBankAccount] = useState<{ bank: string; name: string; number: string } | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [manualChecking, setManualChecking] = useState(false);
  const [manualNote, setManualNote] = useState<string | null>(null);
  const [activeOrderNumber, setActiveOrderNumber] = useState<string | undefined>(orderNumber);
  const [terminalLocked, setTerminalLocked] = useState(false);

  useEffect(() => {
    if (orderNumber) setActiveOrderNumber(orderNumber);
  }, [orderNumber]);

  const onSuccessRef = useRef(onSuccess);
  const startChargeRef = useRef(startCharge);
  onSuccessRef.current = onSuccess;
  startChargeRef.current = startCharge;

  const navy = tone === "navy";
  const parsed = parseMalawiMobileMoney(mobile);
  const digits = mobile.replace(/\D/g, "");
  const invalidMobile = channel === "mobile" && digits.length >= 9 && !parsed;

  // Countdown timer from expiresAt
  useEffect(() => {
    if (!expiresAt || state !== "pending") {
      setRemainingSeconds(null);
      return;
    }
    const target = new Date(expiresAt).getTime();
    const update = () => {
      const diff = Math.max(0, Math.floor((target - Date.now()) / 1000));
      setRemainingSeconds(diff);
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [expiresAt, state]);

  const handleStart = useCallback(async () => {
    if (channel === "mobile") {
      const number = parseMalawiMobileMoney(mobile);
      if (!number) {
        setError("Enter a valid Airtel or TNM number.");
        return;
      }
    }
    setError(null);
    setManualNote(null);
    setState("pending");
    try {
      const started = await startChargeRef.current({
        channel,
        mobile: channel === "mobile" ? parseMalawiMobileMoney(mobile)?.mobile : undefined,
      });
      if (!started.chargeId) throw new Error("Could not start payment.");
      setChargeId(started.chargeId);
      if ((started as { orderNumber?: string }).orderNumber) {
        setActiveOrderNumber((started as { orderNumber?: string }).orderNumber);
      }
      if (started.account) setBankAccount(started.account);
      if (started.expiresAt) setExpiresAt(started.expiresAt);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong. Please try again.";
      if (message.toLowerCase().includes("already paid")) {
        setState("success");
        onSuccessRef.current?.();
        return;
      }
      if (
        message.toLowerCase().includes("already been initiated") ||
        message.toLowerCase().includes("no longer open for payment")
      ) {
        setTerminalLocked(true);
      }
      setError(message);
      setState("form");
    }
  }, [channel, mobile]);

  // Polling logic:
  // Poll every 5s for 2 minutes (24 polls), then every 10s thereafter.
  useEffect(() => {
    if (state !== "pending" || !chargeId) return;
    let stopped = false;
    let pollCount = 0;
    let timer: NodeJS.Timeout;

    const checkStatus = async () => {
      if (stopped) return;
      try {
        const res = await fetch(`${statusUrlBase}/${encodeURIComponent(chargeId)}/status`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          status?: string;
          account?: { bank: string; name: string; number: string };
          expiresAt?: string;
        };
        if (stopped) return;

        if (data.account && !bankAccount) setBankAccount(data.account);
        if (data.expiresAt && !expiresAt) setExpiresAt(data.expiresAt);

        if (data.status === "success") {
          stopped = true;
          if ((data as { orderStatus?: string }).orderStatus === "review") {
            setState("review");
          } else {
            setState("success");
            onSuccessRef.current?.();
          }
        } else if (data.status === "failed") {
          stopped = true;
          setTerminalLocked(true);
          setError(
            channel === "bank"
              ? "The transfer wasn't completed. Please place a new order to try again."
              : "The payment wasn't completed. Check your PIN and balance, then place a new order to try again."
          );
          setState("form");
          setChargeId(null);
        } else if (data.status === "expired") {
          stopped = true;
          setTerminalLocked(true);
          setError(
            channel === "bank"
              ? "This payment window has ended. If you sent a different amount, it will be refunded automatically. Place a new order to try again."
              : "This payment window has ended. Please place a new order to try again."
          );
          setState("form");
          setChargeId(null);
        } else if (data.status === "review") {
          stopped = true;
          setState("review");
          setChargeId(null);
        }
      } catch {
        /* background sweep still records charge if client network drops */
      }
    };

    const scheduleNext = () => {
      if (stopped) return;
      pollCount++;
      const delay = pollCount <= 24 ? 5000 : 10000;
      timer = setTimeout(async () => {
        await checkStatus();
        scheduleNext();
      }, delay);
    };

    // First check immediately
    void checkStatus().then(scheduleNext);

    // Also check immediately when tab becomes visible again (e.g. returning from banking app)
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkStatus();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [state, chargeId, statusUrlBase, channel, bankAccount, expiresAt]);

  const handleManualCheck = async () => {
    if (!chargeId || manualChecking) return;
    setManualChecking(true);
    setManualNote(null);
    try {
      const res = await fetch(`${statusUrlBase}/${encodeURIComponent(chargeId)}/status`);
      if (res.ok) {
        const data = (await res.json()) as { status?: string };
        if (data.status === "success") {
          setState("success");
          onSuccessRef.current?.();
          return;
        }
      }
      setManualNote("We haven't received it yet. This can take a few minutes. Try again shortly.");
    } catch {
      setManualNote("Status check unavailable right now. Please try again in a moment.");
    } finally {
      setManualChecking(false);
    }
  };

  const handleCancel = async () => {
    if (chargeId) {
      try {
        await fetch("/api/payments/cancel", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chargeId }),
        });
      } catch {}
    }
    setState("form");
    setChargeId(null);
    setBankAccount(null);
    setExpiresAt(null);
    setTerminalLocked(true);
    setError("Payment cancelled.");
    onCancel?.();
  };

  const formatCountdown = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  return (
    <div className="mt-6">
      {reassurance && state !== "success" && state !== "review" && (
        <p className={`font-display text-lg ${navy ? "text-gold-300" : "text-indigo-950"}`}>{reassurance}</p>
      )}
      {activeOrderNumber && (
        <p className={`mt-1 font-mono text-xs ${navy ? "text-ivory/60" : "text-indigo-950/50"}`}>
          Reference: {activeOrderNumber}
        </p>
      )}

      {/* REVIEW STATE (late success or amount mismatch) */}
      {state === "review" && (
        <div className="mt-3 rounded-2xl bg-gold-400/15 p-4 text-center">
          <p className="font-display text-base text-indigo-950">Payment received — under review</p>
          <p className="mt-1 text-xs text-indigo-950/70">
            Our team is reviewing your deposit and will update your order shortly.
          </p>
        </div>
      )}

      {/* SUCCESS STATE */}
      {state === "success" && (
        <div className="mt-3 rounded-2xl bg-ivory/70 p-4 text-center">
          <CheckCircle2 className="mx-auto h-6 w-6 text-moss" />
          <p className="mt-3 font-display text-lg text-indigo-950">Payment received</p>
        </div>
      )}

      {/* PENDING MOBILE STATE */}
      {state === "pending" && channel === "mobile" && (
        <div className={`rounded-2xl p-4 text-center ${navy ? "bg-white/10 text-ivory" : "bg-ivory/70 text-indigo-950"}`}>
          <BrandLoader compact label="Approve payment on your phone" />
          {mobile && <p className={`mt-2 text-sm ${navy ? "text-ivory/70" : "text-indigo-950/60"}`}>{mobile}</p>}
          {remainingSeconds !== null && remainingSeconds > 0 && (
            <p className={`mt-2 font-mono text-xs ${navy ? "text-gold-300" : "text-gold-600"}`}>
              Time remaining: {formatCountdown(remainingSeconds)}
            </p>
          )}
          <button
            type="button"
            className={`mt-4 text-xs underline ${navy ? "text-ivory/60 hover:text-ivory" : "text-indigo-950/60 hover:text-indigo-950"}`}
            onClick={() => void handleCancel()}
          >
            Cancel
          </button>
        </div>
      )}

      {/* PENDING BANK TRANSFER STATE */}
      {state === "pending" && channel === "bank" && (
        <div className={`rounded-2xl p-5 ${navy ? "bg-white/10 text-ivory" : "bg-ivory/80 text-indigo-950"} border border-indigo-950/10`}>
          <p className="eyebrow text-gold-600 text-center">Transfer details</p>
          <p className="mt-1 text-center font-display text-base">Send exact deposit from your banking app</p>

          {bankAccount ? (
            <div className="mt-4 space-y-3 rounded-xl bg-white/70 p-4 text-indigo-950 shadow-sm text-sm">
              <div className="flex justify-between border-b border-indigo-950/10 pb-2">
                <span className="text-indigo-950/60">Bank</span>
                <span className="font-medium">{bankAccount.bank}</span>
              </div>
              <div className="flex justify-between border-b border-indigo-950/10 pb-2">
                <span className="text-indigo-950/60">Account Name</span>
                <span className="font-medium">{bankAccount.name}</span>
              </div>
              <div className="flex items-center justify-between border-b border-indigo-950/10 pb-2">
                <span className="text-indigo-950/60">Account Number</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold tracking-wider">{bankAccount.number}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(bankAccount.number);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="p-1 text-indigo-950/60 hover:text-indigo-950"
                    title="Copy account number"
                  >
                    {copied ? <Check className="h-4 w-4 text-moss" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              {exactAmountMwk && (
                <div className="flex justify-between border-b border-indigo-950/10 pb-2">
                  <span className="text-indigo-950/60">Exact Amount</span>
                  <span className="font-mono font-bold text-moss">MWK {exactAmountMwk.toLocaleString()}</span>
                </div>
              )}
              {orderNumber && (
                <div className="flex justify-between">
                  <span className="text-indigo-950/60">Reference</span>
                  <span className="font-mono font-medium">{orderNumber}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="py-6">
              <BrandLoader compact label="Please Wait for Account Details to Wire the Deposit to" />
            </div>
          )}

          {remainingSeconds !== null && remainingSeconds > 0 && (
            <p className={`mt-4 text-center font-mono text-xs ${navy ? "text-gold-300" : "text-gold-600"}`}>
              Window expires in: {formatCountdown(remainingSeconds)}
            </p>
          )}

          {manualNote && <p className="mt-3 text-center text-xs text-gold-300">{manualNote}</p>}

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              disabled={manualChecking}
              onClick={() => void handleManualCheck()}
              className={`w-full rounded-full py-3 text-sm font-medium ${
                navy ? "bg-gold-400 text-indigo-950 hover:bg-gold-300" : "bg-indigo-950 text-ivory hover:bg-indigo-900"
              }`}
            >
              {manualChecking ? "Checking..." : "Verify"}
            </button>
            <button
              type="button"
              onClick={() => void handleCancel()}
              className={`w-full py-2 text-center text-xs ${navy ? "text-ivory/60 hover:text-ivory" : "text-indigo-950/60 hover:text-indigo-950"}`}
            >
              Cancel payment
            </button>
          </div>
        </div>
      )}

      {/* FORM STATE */}
      {state === "form" && (
        <div className={reassurance ? "mt-4" : undefined}>
          {/* Method selector tabs */}
          <div className="mb-4 flex rounded-xl border border-indigo-950/15 p-1 bg-stone-150/40">
            <button
              type="button"
              className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                channel === "mobile"
                  ? navy
                    ? "bg-gold-400 text-indigo-950 shadow"
                    : "bg-white text-indigo-950 shadow"
                  : navy
                    ? "text-ivory/60 hover:text-ivory"
                    : "text-indigo-950/60 hover:text-indigo-950"
              }`}
              onClick={() => {
                setChannel("mobile");
                setError(null);
              }}
            >
              <Smartphone className="h-3.5 w-3.5" /> Mobile Money
            </button>
            <button
              type="button"
              className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                channel === "bank"
                  ? navy
                    ? "bg-gold-400 text-indigo-950 shadow"
                    : "bg-white text-indigo-950 shadow"
                  : navy
                    ? "text-ivory/60 hover:text-ivory"
                    : "text-indigo-950/60 hover:text-indigo-950"
              }`}
              onClick={() => {
                setChannel("bank");
                setError(null);
              }}
            >
              <Building2 className="h-3.5 w-3.5" /> Bank Transfer
            </button>
          </div>

          {channel === "mobile" ? (
            <div>
              <label className={`block text-xs ${navy ? "text-ivory/60" : "text-indigo-950/50"}`} htmlFor={fieldId}>
                Mobile Money Number (Airtel or TNM)
              </label>
              <input
                id={fieldId}
                className="mt-2 w-full rounded-full border border-indigo-950/15 bg-ivory px-4 py-3 text-sm text-indigo-950 outline-none focus:border-gold-500"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="088 or 099..."
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value);
                  setError(null);
                }}
              />
              {invalidMobile && <p className="mt-2 text-xs text-rust">Enter a valid 08... or 09... number</p>}
            </div>
          ) : (
            <div className={`rounded-xl p-3 text-xs leading-relaxed ${navy ? "bg-white/5 text-ivory/70" : "bg-stone-150/60 text-indigo-950/70"}`}>
              We will generate a one-off bank account for this deposit. Transfer from your banking app within 10 minutes.
            </div>
          )}

          {error && <p className="mt-3 text-sm text-rust">{error}</p>}
          {disabled && disabledReason && <p className="mt-3 text-center text-xs text-rust">{disabledReason}</p>}

          {terminalLocked && onRetryNewOrder ? (
            <button
              type="button"
              className={`mt-4 w-full rounded-full py-3.5 text-sm font-medium tracking-wide ${
                navy ? "bg-gold-400 text-indigo-950 hover:bg-gold-300" : "bg-indigo-950 text-ivory hover:bg-indigo-900"
              }`}
              onClick={onRetryNewOrder}
            >
              Try again (new order)
            </button>
          ) : (
            <button
              type="button"
              className={`mt-4 w-full rounded-full py-3.5 text-sm font-medium tracking-wide disabled:opacity-50 ${
                navy ? "bg-gold-400 text-indigo-950 hover:bg-gold-300" : "bg-indigo-950 text-ivory hover:bg-indigo-900"
              }`}
              disabled={disabled || terminalLocked || (channel === "mobile" && !parsed)}
              onClick={() => void handleStart()}
            >
              {payLabel}
            </button>
          )}
        </div>
      )}

      {onCancel && state === "pending" && channel === "mobile" && (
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

