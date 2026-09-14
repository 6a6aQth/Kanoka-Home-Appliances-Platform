import { Product } from "@/lib/types";
import ProductRail from "./ProductRail";

export default function FeaturedProducts({ products = [] }: { products: Product[] }) {
  return (
    <ProductRail
      eyebrow="Editor's Selection"
      title="Featured this month"
      products={products.slice(0, 4)}
    />
  );
}
