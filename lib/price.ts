export function hasDiscount(price: number, compareAtPrice?: number): boolean {
  return typeof compareAtPrice === "number" && compareAtPrice > price;
}
