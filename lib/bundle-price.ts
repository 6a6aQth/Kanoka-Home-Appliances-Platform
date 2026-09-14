/**
 * Split a bundle price across SKUs so line snapshots sum to bundle_price_mwk.
 * Remainder goes on the last item to absorb integer rounding.
 */
export function allocateBundleUnitPrices(
  listPrices: { productId: string; listPriceMwk: number }[],
  bundlePriceMwk: number
): Map<string, number> {
  const out = new Map<string, number>();
  if (listPrices.length === 0) return out;

  const totalList = listPrices.reduce((sum, row) => sum + row.listPriceMwk, 0);
  if (totalList <= 0) {
    const base = Math.floor(bundlePriceMwk / listPrices.length);
    let used = 0;
    listPrices.forEach((row, i) => {
      const price = i === listPrices.length - 1 ? bundlePriceMwk - used : base;
      used += price;
      out.set(row.productId, price);
    });
    return out;
  }

  let used = 0;
  listPrices.forEach((row, i) => {
    const price =
      i === listPrices.length - 1
        ? bundlePriceMwk - used
        : Math.floor((bundlePriceMwk * row.listPriceMwk) / totalList);
    used += price;
    out.set(row.productId, price);
  });
  return out;
}
