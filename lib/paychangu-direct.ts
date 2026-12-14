/**
 * lib/paychangu-direct.ts
 *
 * Everything that talks to Paychangu lives in one file, so nothing else needs to
 * know its response shapes.  Mobile-money and bank-transfer both live here.
 *
 * Rules this file enforces:
 *   1. Only a status check that says `success` means paid.
 *   2. An error never changes state — timeouts and 5xx are returned as `unknown`.
 *   3. Customers never see Paychangu's messages.
 *   4. At most one Paychangu call per charge in any 4-second span (enforced by callers).
 */

import { randomInt } from "crypto";
import { OPTIONS, holdMinutes as configHoldMinutes } from "@/lib/payments-config";

const BASE_URL = "https://api.paychangu.com";

export type Method = "airtel_money" | "tnm_mpamba" | "bank_transfer";
export const isBank = (m: Method) => m === "bank_transfer";
export const holdMinutes = (m: Method) => configHoldMinutes(isBank(m));
/** How long expired payments keep being checked after creation. */
export const TRACK_HOURS = OPTIONS.trackHours;

const CHARGE_PREFIX: Record<Method, string> = {
  airtel_money: "airtel",
  tnm_mpamba: "tnm",
  bank_transfer: "bank",
};

// ---------- one fetch wrapper: 15s timeout, never throws on HTTP errors ----------
type ApiResponse = { http: number; body: unknown };

async function call(
  path: string,
  init: { method?: string; json?: unknown } = {}
): Promise<ApiResponse> {
  const key = process.env.PAYCHANGU_SECRET_KEY?.trim();
  if (!key) throw new Error("PAYCHANGU_SECRET_KEY is not set");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(BASE_URL + path, {
      method: init.method ?? "GET",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: init.json ? JSON.stringify(init.json) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
    const body = await res.json().catch(() => null);
    return { http: res.status, body };
  } catch {
    return { http: 0, body: null };
  } finally {
    clearTimeout(timer);
  }
}

export type ErrorKind =
  | "auth"
  | "rate_limited"
  | "server"
  | "network"
  | "not_found"
  | "rejected";

function errorKind(http: number): ErrorKind {
  if (http === 0) return "network";
  if (http === 401 || http === 403) return "auth";
  if (http === 404) return "not_found";
  if (http === 429) return "rate_limited";
  if (http >= 500) return "server";
  return "rejected";
}

/** Paychangu's "message" is sometimes a string, sometimes an object keyed by field. */
function flatten(message: unknown): string {
  return typeof message === "string" ? message : JSON.stringify(message ?? "");
}

function bodyMessage(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  return flatten((body as Record<string, unknown>).message);
}

// ---------- key check ----------
export async function checkSecretKey(): Promise<"ok" | "bad_key" | "unreachable"> {
  const r = await call("/mobile-money/payments/key-check-0000/verify");
  if (r.http === 404) return "ok"; // a good key says "no such charge"
  if (r.http === 401 || r.http === 403) return "bad_key";
  return "unreachable";
}

// ---------- operators (mobile money only) ----------
export interface Operator {
  name: string;
  ref_id: string;
  short_code: string;
}

let operatorCache: { at: number; list: Operator[] } | null = null;

export async function getMobileMoneyOperators(): Promise<Operator[]> {
  if (!operatorCache || Date.now() - operatorCache.at > 6 * 3_600_000) {
    const r = await call("/mobile-money");
    const data = r.body && typeof r.body === "object" ? (r.body as Record<string, unknown>) : null;
    if (r.http === 200 && Array.isArray(data?.data)) {
      operatorCache = { at: Date.now(), list: data.data as Operator[] };
    }
  }
  return operatorCache?.list ?? [];
}

export async function getOperatorRefId(
  shortCode: "airtel" | "tnm"
): Promise<string | null> {
  const list = await getMobileMoneyOperators();
  return list.find((o) => o.short_code === shortCode)?.ref_id ?? null;
}

// ---------- phone numbers ----------
/** Returns `{ local: "0XXXXXXXXX", network: "airtel"|"tnm", method }` or null. */
export function parseMalawiNumber(input: string) {
  let d = input.replace(/[\s()-]/g, "");
  if (d.startsWith("+265")) d = d.slice(4);
  else if (d.startsWith("265") && d.length === 12) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  if (!/^[89]\d{8}$/.test(d)) return null;
  // 09... is Airtel, 08... is TNM. Confirm the ranges if a network adds new prefixes.
  const network = d.startsWith("9") ? ("airtel" as const) : ("tnm" as const);
  const method: Method = network === "airtel" ? "airtel_money" : "tnm_mpamba";
  return { local: "0" + d, network, method };
}

// ---------- charge IDs ----------
const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz"; // no 0 o 1 l i

export function newChargeId(method: Method): string {
  let s = "";
  for (let i = 0; i < 10; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `${CHARGE_PREFIX[method]}-${s}`;
}

// ---------- starting a charge ----------
export type InitiateOutcome =
  | {
      outcome: "accepted";
      refId: string | null;
      traceId: string | null;
      account?: { bank: string; name: string; number: string }; // bank transfer only
    }
  | { outcome: "rejected" | "auth" | "rate_limited" | "unknown"; message: string };

function initiateFailure(r: ApiResponse): InitiateOutcome {
  const kind = errorKind(r.http);
  const message = bodyMessage(r.body) || `HTTP ${r.http}`;
  if (kind === "auth") return { outcome: "auth", message };
  if (kind === "rate_limited") return { outcome: "rate_limited", message };
  if (kind === "network" || kind === "server") return { outcome: "unknown", message };
  return { outcome: "rejected", message };
}

interface Customer {
  email?: string;
  firstName?: string;
  lastName?: string;
}

export async function initiateMobileMoney(
  p: Customer & {
    chargeId: string;
    mobileLocal: string;
    operatorRefId: string;
    amount: number;
  }
): Promise<InitiateOutcome> {
  const r = await call("/mobile-money/payments/initialize", {
    method: "POST",
    json: {
      mobile: p.mobileLocal,
      mobile_money_operator_ref_id: p.operatorRefId,
      amount: String(p.amount), // sent as a string
      charge_id: p.chargeId,
      email: p.email,
      first_name: p.firstName,
      last_name: p.lastName,
    },
  });
  const body = r.body && typeof r.body === "object" ? (r.body as Record<string, unknown>) : null;
  const d = body?.data && typeof body.data === "object" ? (body.data as Record<string, unknown>) : null;
  if (r.http === 200 && d?.charge_id) {
    return {
      outcome: "accepted",
      refId: typeof d.ref_id === "string" ? d.ref_id : null,
      traceId: typeof d.trace_id === "string" ? d.trace_id : null,
    };
  }
  return initiateFailure(r);
}

export async function initiateBankTransfer(
  p: Customer & {
    chargeId: string;
    amount: number;
    mobile?: string;
  }
): Promise<InitiateOutcome> {
  const r = await call("/direct-charge/payments/initialize", {
    method: "POST",
    json: {
      amount: String(p.amount),
      currency: "MWK",
      payment_method: "mobile_bank_transfer",
      charge_id: p.chargeId,
      email: p.email,
      first_name: p.firstName,
      last_name: p.lastName,
      mobile: p.mobile,
    },
  });
  const body = r.body && typeof r.body === "object" ? (r.body as Record<string, unknown>) : null;
  const data = body?.data && typeof body.data === "object" ? (body.data as Record<string, unknown>) : null;
  // bank responses nest the charge under "transaction"
  const t = data?.transaction && typeof data.transaction === "object"
    ? (data.transaction as Record<string, unknown>)
    : null;
  const a = data?.payment_account_details && typeof data.payment_account_details === "object"
    ? (data.payment_account_details as Record<string, unknown>)
    : null;
  if (r.http === 200 && t && typeof a?.account_number === "string") {
    return {
      outcome: "accepted",
      refId: typeof t.ref_id === "string" ? t.ref_id : null,
      traceId: typeof t.trace_id === "string" ? t.trace_id : null,
      account: {
        bank: typeof a.bank_name === "string" ? a.bank_name : "",
        name: typeof a.account_name === "string" ? a.account_name : "",
        number: a.account_number,
      },
    };
  }
  return initiateFailure(r);
}

// ---------- checking a charge ----------
export type ChargeState = "success" | "failed" | "pending" | "unknown";

export type StatusResult =
  | {
      ok: true;
      state: ChargeState;
      amount: number | null;
      currency: string | null;
      feeMwk: number | null;
      completedAt: string | null;
      lastLog: string | null;
      lastLogAt: string | null;
      receipt: string | null;
      payerBank: string | null;
      payerAccountName: string | null;
      payerAccountNumber: string | null;
      raw: unknown;
    }
  | { ok: false; http: number; kind: ErrorKind; message: string };

const FAILED_STATES = new Set([
  "failed",
  "declined",
  "timed_out",
  "cancelled",
  "expired",
  "insufficient_funds",
]);

function classifyState(status: unknown): ChargeState {
  const v = String(status ?? "").toLowerCase();
  if (v === "success") return "success";
  if (v === "pending") return "pending";
  return FAILED_STATES.has(v) ? "failed" : "unknown"; // anything else: never assumed
}

export async function getChargeStatus(
  method: Method,
  chargeId: string
): Promise<StatusResult> {
  const id = encodeURIComponent(chargeId);
  // Mobile money and bank transfer use different endpoints.
  const r = await call(
    isBank(method)
      ? `/direct-charge/transactions/${id}/details`
      : `/mobile-money/payments/${id}/verify`
  );
  const body = r.body && typeof r.body === "object" ? (r.body as Record<string, unknown>) : null;
  // bank responses nest under data.transaction
  const t = isBank(method)
    ? (body?.data && typeof body.data === "object"
        ? ((body.data as Record<string, unknown>).transaction ?? null)
        : null)
    : body?.data;

  // Read the HTTP status first. The "status" word at the top of an error body
  // can say "failed" or "pending" and means nothing about the payment.
  if (r.http !== 200 || !t) {
    return {
      ok: false,
      http: r.http,
      kind: errorKind(r.http),
      message: bodyMessage(body),
    };
  }

  const tx = t as Record<string, unknown>;
  const logs: Array<{ message: string; created_at: string }> = Array.isArray(tx.logs)
    ? (tx.logs as Array<{ message: string; created_at: string }>)
    : [];
  const last = logs[logs.length - 1];

  // Extract fee
  const charges = tx.transaction_charges && typeof tx.transaction_charges === "object"
    ? (tx.transaction_charges as Record<string, unknown>)
    : null;
  const feeMwk = charges?.amount != null ? Math.round(Number(charges.amount)) : null;

  // Extract payer details (bank paid only)
  const auth = tx.authorization && typeof tx.authorization === "object"
    ? (tx.authorization as Record<string, unknown>)
    : null;
  const receipt =
    typeof auth?.mobile_money_trans_id === "string"
      ? auth.mobile_money_trans_id
      : typeof auth?.payer_bank_receipt_number === "string"
        ? auth.payer_bank_receipt_number
        : null;

  return {
    ok: true,
    state: classifyState(tx.status),
    amount: tx.amount != null ? Number(tx.amount) : null,
    currency: typeof tx.currency === "string" ? tx.currency : null,
    feeMwk,
    completedAt: typeof tx.completed_at === "string" ? tx.completed_at : null,
    lastLog: last?.message ?? null,
    lastLogAt: last?.created_at ?? null,
    receipt,
    payerBank: typeof auth?.payer_bank === "string" ? auth.payer_bank : null,
    payerAccountName:
      typeof auth?.payer_account_name === "string" ? auth.payer_account_name : null,
    payerAccountNumber:
      typeof auth?.payer_account_number === "string" ? auth.payer_account_number : null,
    raw: r.body,
  };
}

// ---------- amount currency check ----------
/** Returns true if the currency string means Malawi Kwacha. */
export function isMwk(currency: unknown): boolean {
  if (typeof currency !== "string") return false;
  const c = currency.trim().toUpperCase();
  return c === "MWK" || c === "MK";
}
