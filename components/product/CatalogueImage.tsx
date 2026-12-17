import Image from "next/image";
import ProductVisual from "@/components/product/ProductVisual";
import type { Product } from "@/lib/types";

export default function CatalogueImage({
  src,
  alt,
  icon,
  featured = false,
  contain = false,
  sizes = "(min-width: 1280px) 280px, (min-width: 768px) 33vw, 50vw",
  className = "",
}: {
  src?: string;
  alt: string;
  icon: Product["icon"];
  featured?: boolean;
  /** Keep the whole photo inside the frame. Cover crops to fill the frame. */
  contain?: boolean;
  sizes?: string;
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
        sizes={sizes}
        className={contain ? "object-contain" : "object-cover"}
      />
    </div>
  );
}
