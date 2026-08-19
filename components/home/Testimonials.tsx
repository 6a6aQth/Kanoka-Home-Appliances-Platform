import RatingStars from "@/components/ui/RatingStars";
import { products } from "@/lib/data";

const featured = [
  { review: products[0].reviews[0], product: "Defy 9kg Front Loader" },
  { review: products[9].reviews[0], product: "LG 8kg Front Loader" },
  { review: products[15].reviews[0], product: 'Samsung 32" Smart TV' },
];

export default function Testimonials() {
  return (
    <section className="bg-indigo-950">
      <div className="mx-auto max-w-7xl px-6 py-24 lg:px-10">
        <p className="eyebrow text-gold-400">From the showroom floor</p>
        <h2 className="mt-3 max-w-lg font-display text-3xl text-ivory sm:text-4xl">
          Malawian households, five districts, one standard of delivery
        </h2>

        <div className="mt-14 grid grid-cols-1 gap-8 md:grid-cols-3">
          {featured.map(({ review, product }, i) =>
            review ? (
              <figure key={i} className="rounded-3xl border border-ivory/10 p-8">
                <RatingStars rating={review.rating} size="md" />
                <blockquote className="mt-5 text-ivory/80">"{review.body}"</blockquote>
                <figcaption className="mt-6 border-t border-ivory/10 pt-5">
                  <p className="text-sm font-medium text-ivory">{review.author}</p>
                  <p className="mt-0.5 text-xs text-ivory/40">{review.district} · {product}</p>
                </figcaption>
              </figure>
            ) : null
          )}
        </div>
      </div>
    </section>
  );
}
