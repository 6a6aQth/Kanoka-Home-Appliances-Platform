export function formatMWK(amount: number): string {
  return `MWK ${amount.toLocaleString("en-US")}`;
}

/** Compact admin figure: K2.5m, K552k, or K400. */
export function formatK(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000;
    const digits = millions >= 10 || Number.isInteger(millions) ? 0 : 1;
    return `${sign}K${millions.toFixed(digits)}m`;
  }
  if (abs >= 1_000) {
    const thousands = abs / 1_000;
    const digits = thousands >= 100 || Number.isInteger(thousands) ? 0 : 1;
    return `${sign}K${thousands.toFixed(digits)}k`;
  }
  return `${sign}K${abs.toLocaleString("en-US")}`;
}

export function getProductById(id: string, products: { id: string }[]) {
  return products.find((p) => p.id === id);
}
