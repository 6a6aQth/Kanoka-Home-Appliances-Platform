"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { Star } from "lucide-react";
import { UNVERIFIED_REVIEW_MESSAGE } from "@/lib/review-messages";
import BrandLoader from "@/components/ui/BrandLoader";

type EligibleProduct = {
  productId: string;
  name: string;
  slug: string;
  orderNumber: string;
};

export default function AccountReviews() {
  const [products, setProducts] = useState<EligibleProduct[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/account/reviews");
        const data = (await res.json()) as { products?: EligibleProduct[]; error?: string };
        if (cancelled) return;
        if (!res.ok || !data.products) {
          setLoadError(data.error ?? "Could not load reviews.");
          setProducts([]);
          return;
        }
        setProducts(data.products);
      } catch {
        if (!cancelled) {
          setLoadError("Could not load reviews.");
          setProducts([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function removeProduct(productId: string) {
    setProducts((current) => (current ?? []).filter((item) => item.productId !== productId));
  }

  return (
    <section className="mt-4 rounded-2xl border border-indigo-950/10 bg-white p-6">
      <p className="font-display text-xl text-indigo-950">Reviews</p>
      <p className="mt-1 text-sm text-indigo-950/55">
        Rate a product from an order that is ready for collection.
      </p>

      {products === null && <BrandLoader compact label="Loading reviews" />}

      {loadError && <p className="mt-6 text-sm text-red-700">{loadError}</p>}

      {products && products.length === 0 && !loadError && (
        <p className="mt-6 text-sm text-indigo-950/50">Nothing to review yet.</p>
      )}

      {products && products.length > 0 && (
        <ul className="mt-6 space-y-6">
          {products.map((product) => (
            <li key={product.productId} className="border-t border-indigo-950/10 pt-6 first:border-t-0 first:pt-0">
              <ReviewForm product={product} onDone={() => removeProduct(product.productId)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ReviewForm({ product, onDone }: { product: EligibleProduct; onDone: () => void }) {
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.productId, rating, title, body }),
      });
      const data = (await res.json()) as { review?: { id: string }; error?: string };
      if (res.status === 409) {
        onDone();
        return;
      }
      if (!res.ok || !data.review) {
        setError(data.error ?? UNVERIFIED_REVIEW_MESSAGE);
        return;
      }
      onDone();
    } catch {
      setError("Could not submit your review. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div>
        <Link href={`/products/${product.slug}`} className="font-display text-lg text-indigo-950 hover:text-gold-600">
          {product.name}
        </Link>
        <p className="mt-0.5 font-mono text-xs text-indigo-950/40">{product.orderNumber}</p>
      </div>
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-indigo-950/50">Rating</p>
        <div className="mt-1 flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRating(n)}
              className="p-0.5"
              aria-label={`${n} star${n === 1 ? "" : "s"}`}
            >
              <Star
                className={`h-5 w-5 ${n <= rating ? "fill-gold-500 text-gold-500" : "fill-transparent text-stone-300"}`}
                strokeWidth={1.5}
              />
            </button>
          ))}
        </div>
      </div>
      <label className="block">
        <span className="text-xs font-medium uppercase tracking-wide text-indigo-950/50">Title</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          required
          className="mt-1 w-full rounded-xl border border-indigo-950/15 bg-white px-4 py-2.5 text-sm text-indigo-950 outline-none focus:border-indigo-950"
        />
      </label>
      <label className="block">
        <span className="text-xs font-medium uppercase tracking-wide text-indigo-950/50">Review</span>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={4000}
          required
          rows={3}
          className="mt-1 w-full rounded-xl border border-indigo-950/15 bg-white px-4 py-2.5 text-sm text-indigo-950 outline-none focus:border-indigo-950"
        />
      </label>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="rounded-full bg-indigo-950 px-5 py-2.5 text-sm font-medium text-ivory transition hover:bg-indigo-900 disabled:opacity-40"
      >
        {pending ? "Submitting…" : "Submit review"}
      </button>
    </form>
  );
}
