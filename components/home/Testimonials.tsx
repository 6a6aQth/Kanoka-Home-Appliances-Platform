import RatingStars from "@/components/ui/RatingStars";

const quotes = [
  {
    rating: 5 as const,
    body: "I paid the deposit on my phone. When the machine was ready, I collected it in Lilongwe.",
    author: "Chikondi B.",
    district: "Lilongwe",
    product: "Washing machine",
  },
  {
    rating: 5 as const,
    body: "I sent the balance to the bank and uploaded the slip. They checked it, then told me when to collect.",
    author: "Blessings T.",
    district: "Blantyre",
    product: "Television",
  },
  {
    rating: 5 as const,
    body: "The Mzuzu station is easy to find. I picked up the fridge the day they said it was ready.",
    author: "Patricia L.",
    district: "Mzuzu",
    product: "Fridge",
  },
  {
    rating: 5 as const,
    body: "I ordered from Mangochi. The order page showed each step, and collection was quick.",
    author: "Thokozani M.",
    district: "Mangochi",
    product: "Microwave",
  },
];

export default function Testimonials() {
  return (
    <section className="bg-indigo-950">
      <div className="mx-auto max-w-7xl px-6 py-24 lg:px-10">
        <p className="eyebrow text-gold-400">From the showroom floor</p>
        <h2 className="mt-3 max-w-lg font-display text-3xl text-ivory sm:text-4xl">
          Malawian households, four collection stations
        </h2>

        <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2">
          {quotes.map((review, i) => (
            <figure key={i} className="rounded-3xl border border-ivory/10 p-8">
              <RatingStars rating={review.rating} size="md" />
              <blockquote className="mt-5 text-ivory/80">"{review.body}"</blockquote>
              <figcaption className="mt-6 border-t border-ivory/10 pt-5">
                <p className="text-sm font-medium text-ivory">{review.author}</p>
                <p className="mt-0.5 text-xs text-ivory/40">{review.district} · {review.product}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
