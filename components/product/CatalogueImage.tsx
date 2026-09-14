import Image from "next/image";
import ProductVisual from "@/components/product/ProductVisual";
import { isRemoteImageSrc } from "@/lib/product-image";
import type { Product } from "@/lib/types";

export default function CatalogueImage({
  src,
  alt,
  icon,
  featured = false,
  className = "",
}: {
  src?: string;
  alt: string;
  icon: Product["icon"];
  featured?: boolean;
  className?: string;
}) {
  if (!src) {
    return <ProductVisual icon={icon} featured={featured} className={className} />;
  }

  return (
    <div className={`relative overflow-hidden rounded-2xl bg-indigo-plinth ${className}`}>
      <Image src={src} alt={alt} fill className="object-cover" unoptimized={isRemoteImageSrc(src)} />
    </div>
  );
}
