import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, ShieldCheck, Truck } from "lucide-react";
import { WovenMarkGlyph } from "@/components/brand/WovenMark";

export default function Hero() {
  return (
    <section className="relative overflow-hidden bg-indigo-950">
      <div className="woven-pattern absolute inset-0 w-full lg:w-1/2 opacity-40" />
      <div className="absolute -left-32 top-0 h-96 w-96 rounded-full bg-gold-500/10 blur-3xl" />

      <div className="absolute inset-y-0 right-0 hidden w-1/2 lg:block">
        <Image
          src="/Hero.png"
          alt="Kanoka Home Appliances"
          fill
          className="object-cover"
          priority
          quality={70}
          sizes="(min-width: 1024px) 50vw, 100vw"
        />
      </div>

      <div className="relative mx-auto max-w-7xl px-6 py-8 lg:px-10 lg:py-10">
        <div className="w-full lg:w-1/2 lg:pr-12">
          <div className="mb-4 flex items-center gap-3 text-gold-400">
            <WovenMarkGlyph className="h-6 w-6 shrink-0" />
            <span className="eyebrow min-w-0">Kanoka Group · Home Appliances Division</span>
          </div>
          <h1 className="font-display text-4xl leading-[1.08] text-ivory sm:text-5xl">
            The showroom
            <br />
            for a house that
            <br />
            <span className="text-gold-400">runs itself.</span>
          </h1>
          <p className="mt-6 text-base leading-relaxed text-ivory/60">
            Washing machines, televisions, microwaves, refrigerators and cookers — curated,
            in stock, and ready to collect from four stations in Malawi.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              href="/products"
              className="inline-flex items-center gap-2 rounded-full bg-gold-500 px-7 py-4 text-sm font-medium tracking-wide text-indigo-950 transition hover:bg-gold-400"
            >
              Enter the showroom <ArrowUpRight className="h-4 w-4" />
            </Link>
            <Link
              href="/bundles"
              className="inline-flex items-center gap-2 rounded-full border border-ivory/25 px-7 py-4 text-sm font-medium tracking-wide text-ivory transition hover:border-gold-400 hover:text-gold-400"
            >
              Explore smart bundles
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
