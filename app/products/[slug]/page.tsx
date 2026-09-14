import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ChevronRight } from "lucide-react";
import ProductVisual from "@/components/product/ProductVisual";
import RatingStars from "@/components/ui/RatingStars";
import PurchasePanel from "@/components/product/PurchasePanel";
import ReviewsSection from "@/components/product/ReviewsSection";
import RelatedProducts from "@/components/product/RelatedProducts";
import { productImageMap } from "@/lib/imageMap";
import { getProductBySlug, listProducts } from "@/lib/catalogue";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({ params }: { params: { slug: string } }) {
  const product = await getProductBySlug(params.slug);
  if (!product) notFound();
  const related = (await listProducts({ category: product.category })).filter((p) => p.id !== product.id);
  const imageSrc = productImageMap[product.name];

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 lg:px-10">
      <nav className="mb-8 flex items-center gap-1.5 text-xs text-indigo-950/50">
        <Link href="/" className="hover:text-indigo-950">Home</Link>
        <ChevronRight className="h-3 w-3" />
        <Link href="/products" className="hover:text-indigo-950">Showroom</Link>
        <ChevronRight className="h-3 w-3" />
        <Link href={`/products?category=${encodeURIComponent(product.category)}`} className="hover:text-indigo-950">{product.category}</Link>
        <ChevronRight className="h-3 w-3" />
        <span className="text-indigo-950">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 gap-14 lg:grid-cols-2">
        <div className="lg:sticky lg:top-28 lg:self-start">
          {imageSrc ? (
            <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-indigo-plinth">
              <Image
                src={imageSrc}
                alt={product.name}
                fill
                className="object-cover"
              />
            </div>
          ) : (
            <ProductVisual icon={product.icon} featured className="aspect-square w-full" />
          )}
        </div>

        <div>
          <p className="eyebrow text-gold-600">{product.brand} · {product.category}</p>
          <h1 className="mt-3 font-display text-3xl leading-tight text-indigo-950 sm:text-4xl">{product.name}</h1>
          <div className="mt-4">
            <RatingStars rating={product.rating} reviewCount={product.reviewCount} size="md" />
          </div>

          <p className="mt-6 text-base leading-relaxed text-indigo-950/70">{product.description}</p>

          <ul className="mt-6 space-y-2">
            {product.highlights.map((h) => (
              <li key={h} className="flex items-start gap-2.5 text-sm text-indigo-950/70">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-500" />
                {h}
              </li>
            ))}
          </ul>

          <div className="mt-10 border-t border-indigo-950/10 pt-8">
            <PurchasePanel product={product} />
          </div>

          <div className="mt-10 border-t border-indigo-950/10 pt-8">
            <p className="eyebrow text-indigo-950/40">Specifications</p>
            <dl className="mt-4 divide-y divide-indigo-950/10">
              {product.specs.map((s) => (
                <div key={s.label} className="flex items-center justify-between py-3 text-sm">
                  <dt className="text-indigo-950/50">{s.label}</dt>
                  <dd className="font-mono text-indigo-950">{s.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>

      <div className="mt-20 space-y-20">
        <ReviewsSection product={product} />
        <RelatedProducts product={product} related={related} />
      </div>
    </div>
  );
}
