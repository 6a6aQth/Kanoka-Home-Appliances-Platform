import PromoBanners from "@/components/home/PromoBanners";
import ProductsBrowser from "@/components/product/ProductsBrowser";
import { listProducts } from "@/lib/catalogue";

export const revalidate = 120;

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: { category?: string };
}) {
  const products = await listProducts();
  return (
    <>
      <PromoBanners variant="showroom" />
      <ProductsBrowser products={products} initialCategory={searchParams.category} />
    </>
  );
}
