import { PaychanguHttpError, withBackoff } from "@/lib/retry";

const PAYCHANGU_BASE_URL = "https://api.paychangu.com";

export type MobileMoneyOperator = {
  name: string;
  ref_id: string;
  short_code: string;
};

export type ChargeMobileMoneyParams = {
  mobile: string;
  mobileMoneyOperatorRefId: string;
  amount: number;
  chargeId: string;
  email?: string;
  firstName?: string;
  lastName?: string;
};

export type VerifyDirectChargeResult = {
  status: string;
  chargeId: string;
  amount: number;
  currency: string;
  mode: string;
  completedAt: string | null;
  raw: unknown;
};

type OperatorCache = { at: number; operators: MobileMoneyOperator[] };

let operatorCache: OperatorCache | null = null;
const OPERATOR_CACHE_MS = 10 * 60 * 1000;

function secretKey(): string {
  const key = process.env.PAYCHANGU_SECRET_KEY?.trim();
  if (!key) {
    throw new Error("PAYCHANGU_SECRET_KEY is not configured");
  }
  return key;
}

function authHeaders(json = false): HeadersInit {
  return {
    Accept: "application/json",
    Authorization: `Bearer ${secretKey()}`,
    ...(json ? { "Content-Type": "application/json" } : {}),
  };
}

async function readJson(response: Response): Promise<{ text: string; body: Record<string, unknown> }> {
  const text = await response.text();
  try {
    const parsed = JSON.parse(text) as unknown;
    if (parsed && typeof parsed === "object") {
      return { text, body: parsed as Record<string, unknown> };
    }
  } catch {
    /* fall through */
  }
  return { text, body: {} };
}

function messageFrom(body: Record<string, unknown>, fallback: string): string {
  return typeof body.message === "string" && body.message.trim() ? body.message.trim() : fallback;
}

export async function getMobileMoneyOperators(): Promise<MobileMoneyOperator[]> {
  if (operatorCache && Date.now() - operatorCache.at < OPERATOR_CACHE_MS) {
    return operatorCache.operators;
  }

  const operators = await withBackoff(async () => {
    const response = await fetch(`${PAYCHANGU_BASE_URL}/mobile-money`, {
      headers: authHeaders(),
    });
    const { text, body } = await readJson(response);
    if (!response.ok || body.status !== "success" || !Array.isArray(body.data)) {
      throw new PaychanguHttpError(
        `Paychangu operator lookup failed: ${messageFrom(body, response.statusText)}`,
        response.status,
        text
      );
    }
    return body.data
      .map((row) => {
        if (!row || typeof row !== "object") return null;
        const item = row as Record<string, unknown>;
        if (typeof item.name !== "string" || typeof item.ref_id !== "string") return null;
        return {
          name: item.name,
          ref_id: item.ref_id,
          short_code: typeof item.short_code === "string" ? item.short_code : "",
        };
      })
      .filter((row): row is MobileMoneyOperator => row !== null);
  });

  operatorCache = { at: Date.now(), operators };
  return operators;
}

/**
 * Starts a mobile-money prompt. `data.status` on this response is only the
 * initial state (usually pending). It is not a payment result.
 */
export async function chargeMobileMoney(
  params: ChargeMobileMoneyParams
): Promise<{ chargeId: string; initialStatus: string }> {
  return withBackoff(async () => {
    const response = await fetch(`${PAYCHANGU_BASE_URL}/mobile-money/payments/initialize`, {
      method: "POST",
      headers: authHeaders(true),
      body: JSON.stringify({
        mobile: params.mobile,
        mobile_money_operator_ref_id: params.mobileMoneyOperatorRefId,
        amount: String(params.amount),
        charge_id: params.chargeId,
        email: params.email,
        first_name: params.firstName,
        last_name: params.lastName,
      }),
    });
    const { text, body } = await readJson(response);
    const data =
      body.data && typeof body.data === "object" ? (body.data as Record<string, unknown>) : null;
    if (!response.ok || body.status !== "success" || !data) {
      throw new PaychanguHttpError(
        messageFrom(body, `Paychangu direct charge failed (${response.status})`),
        response.status,
        text
      );
    }
    const chargeId = typeof data.charge_id === "string" && data.charge_id.trim() ? data.charge_id : params.chargeId;
    const initialStatus = typeof data.status === "string" ? data.status : "pending";
    return { chargeId, initialStatus };
  });
}

export async function verifyDirectCharge(chargeId: string): Promise<VerifyDirectChargeResult> {
  return withBackoff(async () => {
    const response = await fetch(
      `${PAYCHANGU_BASE_URL}/mobile-money/payments/${encodeURIComponent(chargeId)}/verify`,
      { headers: authHeaders() }
    );
    const { text, body } = await readJson(response);
    if (!response.ok) {
      throw new PaychanguHttpError(
        `Paychangu verify failed: ${messageFrom(body, response.statusText)}`,
        response.status,
        text
      );
    }
    const data =
      body.data && typeof body.data === "object" ? (body.data as Record<string, unknown>) : null;
    if (!data || typeof data.status !== "string") {
      throw new PaychanguHttpError("Paychangu verify returned no charge", response.status, text);
    }
    const amount = typeof data.amount === "string" ? Number(data.amount) : Number(data.amount ?? NaN);
    return {
      status: data.status,
      chargeId: typeof data.charge_id === "string" ? data.charge_id : chargeId,
      amount,
      currency: typeof data.currency === "string" ? data.currency : "",
      mode: typeof data.mode === "string" ? data.mode : "",
      completedAt: typeof data.completed_at === "string" ? data.completed_at : null,
      raw: data,
    };
  });
}
