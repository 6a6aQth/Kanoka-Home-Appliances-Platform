import { WovenDivider } from "@/components/brand/WovenMark";

export default function BrandStrip() {
  return (
    <section className="bg-ivory">
      <WovenDivider />
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-6 py-20 lg:grid-cols-3 lg:px-10">
        <div>
          <p className="eyebrow text-gold-600">Est. 2026</p>
          <h3 className="mt-3 font-display text-2xl text-indigo-950">Part of Kanoka Group</h3>
        </div>
        <p className="text-indigo-950/60 lg:col-span-2 lg:text-lg lg:leading-relaxed">
          Kanoka Group is a multi-sector conglomerate operating across essential Malawian
          industries. The Home Appliances division brings that same standard of trusted
          quality into every kitchen, lounge and laundry room we deliver to.
        </p>
      </div>
    </section>
  );
}
