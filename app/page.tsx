import Hero from "@/components/home/Hero";
import CategoryGrid from "@/components/home/CategoryGrid";
import FeaturedProducts from "@/components/home/FeaturedProducts";
import NewArrivals from "@/components/home/NewArrivals";
import BundleShowcase from "@/components/home/BundleShowcase";
import DeliveryNetwork from "@/components/home/DeliveryNetwork";
import Testimonials from "@/components/home/Testimonials";
import BrandStrip from "@/components/home/BrandStrip";
import Partners from "@/components/home/Partners";
import { listBrands } from "@/lib/brands";
import { listBundles, listCategories, listDeliveryStations, listProducts } from "@/lib/catalogue";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [categories, products, bundles, stations] = await Promise.all([
    listCategories(),
    listProducts(),
    listBundles(),
    listDeliveryStations(),
  ]);
  const partners = await listBrands()
    .then((rows) => rows.flatMap((brand) => (brand.logoUrl ? [{ id: brand.id, name: brand.name, logoUrl: brand.logoUrl }] : [])))
    .catch(() => []);
  const featured = products.filter((p) => p.featured);
  const newArrivals = products.filter((p) => p.newArrival);

  return (
    <>
      <Hero />
      <CategoryGrid categories={categories} />
      <FeaturedProducts products={featured} />
      <NewArrivals products={newArrivals} />
      <BundleShowcase bundles={bundles} products={products} />
      <DeliveryNetwork stations={stations} />
      <Testimonials />
      <Partners brands={partners} />
      <BrandStrip />
    </>
  );
}
