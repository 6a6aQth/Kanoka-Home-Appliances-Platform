import { createHmac, timingSafeEqual } from "node:crypto";

export function paychanguSignatureHeader(headers: Headers): string | null {
  return (
    headers.get("Signature") ??
    headers.get("signature") ??
    headers.get("x-paychangu-signature") ??
    headers.get("x-signature")
  );
}

export function verifyPaychanguSignature(payload: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const clean = signature.replace(/^(sha256=|paychangu-signature=)/i, "").trim();
  const expected = createHmac("sha256", secret).update(payload, "utf8").digest("hex");
  const a = Buffer.from(clean, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
