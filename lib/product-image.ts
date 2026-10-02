export function productImageSrc(product: {
  name: string;
  imageUrl?: string | null;
  imageUrls?: string[] | null;
}): string | undefined {
  const uploaded = product.imageUrl?.trim() || product.imageUrls?.find((url) => url?.trim())?.trim();
  return uploaded || undefined;
}

export function isRemoteImageSrc(src: string): boolean {
  return src.startsWith("https://") || src.startsWith("http://");
}
