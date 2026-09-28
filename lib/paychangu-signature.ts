import { createHmac, timingSafeEqual } from "node:crypto";

/** Direct Charge webhooks sign with `Signature`. The hosted-checkout header is not accepted. */
export function paychanguSignatureHeader(headers: Headers): string | null {
  return headers.get("signature");
}

export function verifyPaychanguSignature(payload: string, signature: string | null, secret: string): boolean {
  if (!signature || !secret) return false;
  const clean = signature.replace(/^(sha256=|paychangu-signature=)/i, "").trim();
  const expected = createHmac("sha256", secret).update(payload, "utf8").digest("hex");
  if (clean.length !== expected.length || clean.length === 0) return false;
  try {
    return timingSafeEqual(Buffer.from(clean, "hex"), Buffer.from(expected, "hex"));
  } catch {
    return false;
  }
}
