import Hero from "@/components/home/Hero";
import CategoryGrid from "@/components/home/CategoryGrid";
import FeaturedProducts from "@/components/home/FeaturedProducts";
import NewArrivals from "@/components/home/NewArrivals";
import BundleShowcase from "@/components/home/BundleShowcase";
import DeliveryNetwork from "@/components/home/DeliveryNetwork";
import Testimonials from "@/components/home/Testimonials";
import BrandStrip from "@/components/home/BrandStrip";
import Partners from "@/components/home/Partners";
import PromoBanners from "@/components/home/PromoBanners";
import { listBrands } from "@/lib/brands";
import { listBundles, listCategories, listDeliveryStations, listProducts } from "@/lib/catalogue";

export const revalidate = 120;

export default async function HomePage() {
  const [categories, products, bundles, stations, brandRows] = await Promise.all([
    listCategories(),
    listProducts(),
    listBundles(),
    listDeliveryStations(),
    listBrands().catch(() => []),
  ]);
  const partners = brandRows.flatMap((brand) =>
    brand.logoUrl ? [{ id: brand.id, name: brand.name, logoUrl: brand.logoUrl }] : []
  );
  const featured = products.filter((p) => p.featured);
  const newArrivals = products.filter((p) => p.newArrival);

  return (
    <>
      <Hero />
      <CategoryGrid categories={categories} />
      <PromoBanners variant="showroom" />
      <FeaturedProducts products={featured} />
      <NewArrivals products={newArrivals} />
      <PromoBanners variant="kitchen" />
      <BundleShowcase bundles={bundles} products={products} />
      <DeliveryNetwork stations={stations} />
      <Testimonials />
      <Partners brands={partners} />
      <BrandStrip />
    </>
  );
}
