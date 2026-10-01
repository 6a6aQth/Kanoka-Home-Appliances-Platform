import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import type { Category } from "@/lib/types";

const categoryImages: Record<string, string> = {
  Cookers: "/Cookers.jpg",
  Microwaves: "/Microwaves.webp",
  Refrigerators: "/Refrigerators.webp",
  Televisions: "/Televisions.webp",
  "Washing Machines": "/Washing Machines.jpg",
};

const categoryCopy: Record<string, string> = {
  "Washing Machines": "Front loaders, top loaders & combos",
  Televisions: "HD to Neo QLED, 32\" to 85\"",
  Microwaves: "Solo, grill & digital models",
  Refrigerators: "Single & double door cooling",
  Cookers: "Gas, electric & built-in ovens",
};

function rowClass(index: number) {
  if (index < 2) return "";
  if (index === 2) return "hidden sm:block";
  if (index < 5) return "hidden lg:block";
  return "hidden";
}

export default function CategoryGrid({ categories = [] }: { categories: { name: Category; slug: string }[] }) {
  return (
    <section className="mx-auto max-w-7xl px-6 py-16 lg:px-10">
      <div className="mb-12 flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-gold-600">Departments</p>
          <h2 className="mt-3 font-display text-3xl text-indigo-950 sm:text-4xl">Shop by category</h2>
        </div>
        <Link href="/products" className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-indigo-950 hover:text-gold-600">
          View full catalogue <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
        {categories.map((c, index) => (
          <Link key={c.slug} href={`/products?category=${encodeURIComponent(c.name)}`} className={`group ${rowClass(index)}`}>
            <div className="relative aspect-square w-full transition-transform duration-500 group-hover:-translate-y-1 overflow-hidden rounded-2xl bg-indigo-plinth">
              {categoryImages[c.name] ? (
                <Image src={categoryImages[c.name]} alt={c.name} fill className="object-cover" />
              ) : null}
            </div>
            <p className="mt-4 font-display text-base text-indigo-950">{c.name}</p>
            {categoryCopy[c.name] ? (
              <p className="mt-1 text-xs text-indigo-950/50">{categoryCopy[c.name]}</p>
            ) : null}
          </Link>
        ))}
      </div>
    </section>
  );
}
