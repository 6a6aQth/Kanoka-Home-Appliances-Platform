import Link from "next/link";
import Image from "next/image";
import { OrganicButton } from "@/components/ui/organic-button";

const departments = [
  {
    name: "Cookers",
    category: "Gas Cooker",
    image: "/Cookers.jpg",
    copy: "Gas, electric & built-in ovens",
  },
  {
    name: "Microwaves",
    category: "Microwave",
    image: "/Microwaves.webp",
    copy: "Solo, grill & digital models",
  },
  {
    name: "Refrigerators",
    category: "Refridgerator",
    image: "/Refrigerators.webp",
    copy: "Single & double door cooling",
  },
  {
    name: "Televisions",
    category: "Smart TV",
    image: "/Televisions.webp",
    copy: "HD to Neo QLED, 32\" to 85\"",
  },
  {
    name: "Washing Machines",
    category: "Front Load Washing Machine",
    image: "/Washing Machines.jpg",
    copy: "Front loaders, top loaders & combos",
  },
] as const;

export default function CategoryGrid() {
  return (
    <section className="mx-auto max-w-7xl px-6 py-16 lg:px-10">
      <div className="mb-12 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-gold-600">Departments</p>
          <h2 className="mt-3 font-display text-3xl text-indigo-950 sm:text-4xl">Shop by category</h2>
        </div>
        <OrganicButton href="/products" label="View full catalogue" size="sm" />
      </div>

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
        {departments.map((department) => (
          <Link key={department.name} href={`/products?category=${encodeURIComponent(department.category)}`} className="group">
            <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-indigo-plinth transition-transform duration-500 group-hover:-translate-y-1">
              <Image src={department.image} alt={department.name} fill className="object-cover" />
            </div>
            <p className="mt-4 font-display text-base text-indigo-950">{department.name}</p>
            <p className="mt-1 text-xs text-indigo-950/50">{department.copy}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
