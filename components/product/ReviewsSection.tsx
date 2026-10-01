"use client";

import { FormEvent, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BadgeCheck, Star } from "lucide-react";
import { Product, Review } from "@/lib/types";
import RatingStars from "@/components/ui/RatingStars";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";
import { UNVERIFIED_REVIEW_MESSAGE } from "@/lib/review-messages";

export default function ReviewsSection({ product }: { product: Product }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const [items, setItems] = useState<Review[]>(product.reviews);
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const reviewCount = items.length;
  const ratingAvg =
    reviewCount === 0 ? 0 : Math.round((items.reduce((sum, r) => sum + r.rating, 0) / reviewCount) * 10) / 10;

  function startWrite() {
    if (!user) {
      router.push(loginHref(pathname));
      return;
    }
    setError(null);
    setOpen((v) => !v);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id, rating, title, body }),
      });
      const data = (await res.json()) as { review?: Review; error?: string };
      if (res.status === 401) {
        router.push(loginHref(pathname));
        return;
      }
      if (!res.ok || !data.review) {
        setError(data.error ?? UNVERIFIED_REVIEW_MESSAGE);
        return;
      }
      setItems((prev) => [data.review!, ...prev]);
      setTitle("");
      setBody("");
      setRating(5);
      setOpen(false);
      router.refresh();
    } catch {
      setError("Could not submit your review. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section id="reviews" className="border-t border-indigo-950/10 pt-14">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="eyebrow text-gold-600">Customer Reviews</p>
          <h2 className="mt-3 font-display text-2xl text-indigo-950">
            {reviewCount === 0
              ? "No reviews yet"
              : `${ratingAvg.toFixed(1)} out of 5 · ${reviewCount} reviews`}
          </h2>
        </div>
        <button
          type="button"
          onClick={startWrite}
          className="rounded-full border border-indigo-950 px-6 py-3 text-sm font-medium text-indigo-950 transition hover:bg-indigo-950 hover:text-ivory"
        >
          Write a review
        </button>
      </div>

      {open && user && (
        <form onSubmit={onSubmit} className="mt-8 space-y-4 rounded-2xl border border-indigo-950/10 p-6">
          <p className="text-sm text-indigo-950/70">
            Reviews open once the order is ready for collection. District is taken from that order.
          </p>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-indigo-950/50">Rating</p>
            <div className="mt-2 flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className="p-0.5"
                  aria-label={`${n} star${n === 1 ? "" : "s"}`}
                >
                  <Star
                    className={`h-6 w-6 ${n <= rating ? "fill-gold-500 text-gold-500" : "fill-transparent text-stone-300"}`}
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
              className="mt-2 w-full rounded-xl border border-indigo-950/15 bg-white px-4 py-3 text-sm text-indigo-950 outline-none focus:border-indigo-950"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium uppercase tracking-wide text-indigo-950/50">Review</span>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={4000}
              required
              rows={5}
              className="mt-2 w-full rounded-xl border border-indigo-950/15 bg-white px-4 py-3 text-sm text-indigo-950 outline-none focus:border-indigo-950"
            />
          </label>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={pending}
            className="rounded-full bg-indigo-950 px-6 py-3 text-sm font-medium text-ivory transition hover:bg-indigo-900 disabled:opacity-40"
          >
            {pending ? "Submitting…" : "Submit review"}
          </button>
        </form>
      )}

      <div className="mt-10 space-y-8">
        {items.length > 0 ? (
          items.map((rev) => (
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
