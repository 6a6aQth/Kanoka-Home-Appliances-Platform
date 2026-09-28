export type MobileNetwork = "tnm" | "airtel";

/** 08 is TNM. 09 is Airtel. Accepts 099…, 088…, or +265 / 265 prefixes. */
export function parseMalawiMobileMoney(raw: string): { mobile: string; network: MobileNetwork } | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("265")) digits = digits.slice(3);
  if (digits.length === 9 && (digits.startsWith("8") || digits.startsWith("9"))) {
    digits = `0${digits}`;
  }
  if (digits.length !== 10) return null;
  if (digits.startsWith("08")) return { mobile: digits, network: "tnm" };
  if (digits.startsWith("09")) return { mobile: digits, network: "airtel" };
  return null;
}

export function operatorRefForNetwork(
  network: MobileNetwork,
  operators: Array<{ name: string; ref_id: string; short_code: string }>
): string | null {
  const match = operators.find((op) => {
    const blob = `${op.name} ${op.short_code}`.toLowerCase();
    return network === "tnm" ? blob.includes("tnm") || blob.includes("mpamba") : blob.includes("airtel");
  });
  return match?.ref_id ?? null;
}
