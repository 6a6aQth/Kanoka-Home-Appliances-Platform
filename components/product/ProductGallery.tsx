"use client";

import { useState } from "react";
import CatalogueImage from "@/components/product/CatalogueImage";
import type { Product } from "@/lib/types";

export default function ProductGallery({
  product,
  images,
}: {
  product: Pick<Product, "name" | "icon">;
  images: string[];
}) {
  const [active, setActive] = useState(0);
  const src = images[active];

  return (
    <div>
      <CatalogueImage src={src} alt={product.name} icon={product.icon} featured className="aspect-square w-full" />
      {images.length > 1 && (
        <ul className="mt-3 flex gap-2">
          {images.map((image, index) => (
            <li key={image}>
              <button
                type="button"
                aria-label={`Image ${index + 1}`}
                onClick={() => setActive(index)}
                className={`h-16 w-16 overflow-hidden rounded-xl border ${
                  index === active ? "border-gold-500" : "border-indigo-950/10"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt="" className="h-full w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
