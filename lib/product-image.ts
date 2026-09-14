import { productImageMap } from "@/lib/imageMap";

export function productImageSrc(product: { name: string; imageUrl?: string | null }): string | undefined {
  const uploaded = product.imageUrl?.trim();
  if (uploaded) return uploaded;
  return productImageMap[product.name];
}

export function isRemoteImageSrc(src: string): boolean {
  return src.startsWith("https://") || src.startsWith("http://");
}
