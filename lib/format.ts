export function formatMWK(amount: number): string {
  return `MWK ${amount.toLocaleString("en-US")}`;
}

export function getProductById(id: string, products: { id: string }[]) {
  return products.find((p) => p.id === id);
}
