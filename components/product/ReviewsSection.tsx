import { Product } from "@/lib/types";
import RatingStars from "@/components/ui/RatingStars";
import { BadgeCheck } from "lucide-react";

export default function ReviewsSection({ product }: { product: Product }) {
  return (
    <section id="reviews" className="border-t border-indigo-950/10 pt-14">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="eyebrow text-gold-600">Customer Reviews</p>
          <h2 className="mt-3 font-display text-2xl text-indigo-950">
            {product.reviewCount === 0
              ? "No reviews yet"
              : `${product.rating.toFixed(1)} out of 5 · ${product.reviewCount} reviews`}
          </h2>
        </div>
        <button className="rounded-full border border-indigo-950 px-6 py-3 text-sm font-medium text-indigo-950 transition hover:bg-indigo-950 hover:text-ivory">
          Write a review
        </button>
      </div>

      <div className="mt-10 space-y-8">
        {product.reviews.length > 0 ? (
          product.reviews.map((rev) => (
            <div key={rev.id} className="border-b border-indigo-950/10 pb-8">
              <div className="flex items-center justify-between">
                <RatingStars rating={rev.rating} size="md" />
                <span className="font-mono text-xs text-indigo-950/40">{rev.date}</span>
              </div>
              <h3 className="mt-3 font-display text-lg text-indigo-950">{rev.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-indigo-950/70">{rev.body}</p>
              <div className="mt-3 flex items-center gap-2 text-xs text-indigo-950/50">
                <span>{rev.author} · {rev.district}</span>
                {rev.verifiedPurchase && (
                  <span className="flex items-center gap-1 text-moss">
                    <BadgeCheck className="h-3.5 w-3.5" /> Verified purchase
                  </span>
                )}
              </div>
            </div>
          ))
        ) : (
          <p className="text-sm text-indigo-950/50">No reviews yet — be the first to review this product.</p>
        )}
      </div>
    </section>
  );
}
