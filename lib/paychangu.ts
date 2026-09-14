import { appBaseUrl } from "@/lib/app-url";
import { PaychanguHttpError, withBackoff } from "@/lib/retry";

const PAYCHANGU_PAYMENT_URL = "https://api.paychangu.com/payment";

export type PaychanguVerifyData = {
  tx_ref: string;
  status: string;
  amount: number;
  currency: string;
  reference?: string;
};

function secretKey(): string {
  const key = process.env.PAYCHANGU_SECRET_KEY?.trim();
  if (!key) {
    throw new Error("PAYCHANGU_SECRET_KEY is not configured");
  }
  return key;
}

function splitName(fullName: string): { first_name: string; last_name: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const first_name = parts[0] || "Customer";
  const last_name = parts.slice(1).join(" ") || first_name;
  return { first_name, last_name };
}

export function isPaychanguSuccessStatus(status: string): boolean {
  const s = status.toLowerCase();
  return s === "success" || s === "successful" || s === "completed" || s === "paid";
}

export function isPaychanguFailedStatus(status: string): boolean {
  const s = status.toLowerCase();
  return s === "failed" || s === "cancelled" || s === "canceled" || s === "declined";
}

type CheckoutCreated = {
  message?: string;
  status?: string;
  data?: { checkout_url?: string };
};

export async function createPaychanguCheckout(input: {
  orderId: string;
  amountMwk: number;
  customerName: string;
  customerEmail: string;
  baseUrl?: string;
}): Promise<string> {
  const { first_name, last_name } = splitName(input.customerName);
  const base = (input.baseUrl ?? appBaseUrl()).replace(/\/$/, "");
  const callbackUrl = `${base}/orders/${input.orderId}/confirmation`;
  const returnUrl = `${base}/cart?payment=failed`;

  const checkoutData = {
    tx_ref: input.orderId,
    amount: String(input.amountMwk),
    currency: "MWK",
    callback_url: callbackUrl,
    return_url: returnUrl,
    first_name,
    last_name,
    email: input.customerEmail,
    customization: {
      title: "Kanoka Home Appliances",
      description: `Order ${input.orderId.slice(0, 8)}`,
    },
    meta: {
      order_id: input.orderId,
    },
  };

  return withBackoff(async () => {
    const response = await fetch(PAYCHANGU_PAYMENT_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${secretKey()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(checkoutData),
    });

    const text = await response.text();
    if (!response.ok) {
      throw new PaychanguHttpError(
        `Failed to create Paychangu checkout (${response.status})`,
        response.status,
        text
      );
    }

    let result: CheckoutCreated;
    try {
      result = JSON.parse(text) as CheckoutCreated;
    } catch {
      throw new PaychanguHttpError("Paychangu returned non-JSON", response.status, text);
    }

    const checkoutUrl = result.data?.checkout_url;
    if (result.status !== "success" || !checkoutUrl) {
      throw new PaychanguHttpError(
        result.message || "Paychangu checkout failed",
        502,
        text
      );
    }
    return checkoutUrl;
  });
}

type VerifyResponse = {
  status?: string;
  message?: string;
  data?: {
    tx_ref?: string;
    status?: string;
    amount?: number | string;
    currency?: string;
    reference?: string;
  };
};

export async function verifyPaychanguPayment(txRef: string): Promise<PaychanguVerifyData | null> {
  const url = `https://api.paychangu.com/verify-payment/${encodeURIComponent(txRef)}`;

  return withBackoff(async () => {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${secretKey()}`,
      },
    });

    const text = await response.text();
    if (response.status === 404) return null;
    if (!response.ok) {
      throw new PaychanguHttpError(
        `Paychangu verify failed (${response.status})`,
        response.status,
        text
      );
    }

    let result: VerifyResponse;
    try {
      result = JSON.parse(text) as VerifyResponse;
    } catch {
      throw new PaychanguHttpError("Paychangu verify returned non-JSON", response.status, text);
    }

    const data = result.data;
    if (!data?.tx_ref || !data.status) return null;

    return {
      tx_ref: data.tx_ref,
      status: data.status,
      amount: typeof data.amount === "string" ? Number(data.amount) : Number(data.amount ?? 0),
      currency: data.currency ?? "MWK",
      reference: data.reference,
    };
  });
}
