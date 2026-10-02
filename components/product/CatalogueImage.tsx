import Image from "next/image";
import ProductVisual from "@/components/product/ProductVisual";
import { isRemoteImageSrc } from "@/lib/product-image";
import type { Product } from "@/lib/types";

export default function CatalogueImage({
  src,
  alt,
  icon,
  featured = false,
  contain = false,
  className = "",
}: {
  src?: string;
  alt: string;
  icon: Product["icon"];
  featured?: boolean;
  /** Keep the whole photo inside the frame. Cover crops to fill the frame. */
  contain?: boolean;
  className?: string;
}) {
  if (!src) {
    return <ProductVisual icon={icon} featured={featured} className={className} />;
  }

  return (
    <div className={`relative overflow-hidden rounded-xl bg-[#F3F1EA] ${className}`}>
      <Image
        src={src}
        alt={alt}
        fill
        className={contain ? "object-contain" : "object-cover"}
        unoptimized={isRemoteImageSrc(src)}
      />
    </div>
  );
}
