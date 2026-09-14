import ProductsBrowser from "@/components/product/ProductsBrowser";
import { listProducts } from "@/lib/catalogue";

export const dynamic = "force-dynamic";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: { category?: string };
}) {
  const products = await listProducts();
  return <ProductsBrowser products={products} initialCategory={searchParams.category} />;
}
