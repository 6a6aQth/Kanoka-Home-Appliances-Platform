import { MapPin, Phone, Clock } from "lucide-react";
import { listDeliveryStations } from "@/lib/catalogue";

export const dynamic = "force-dynamic";

export default async function DeliveryPage() {
  const deliveryStations = await listDeliveryStations();

  return (
    <div>
      <section className="bg-indigo-950">
        <div className="woven-pattern absolute inset-0 opacity-30" />
        <div className="relative mx-auto max-w-7xl px-6 py-20 lg:px-10">
          <p className="eyebrow text-gold-400">Delivery Network</p>
          <h1 className="mt-3 max-w-2xl font-display text-4xl text-ivory sm:text-5xl">
            Five districts, delivered to your door
          </h1>
          <p className="mt-5 max-w-xl text-ivory/60">
            Kanoka operates dedicated depots in Lilongwe, Blantyre, Mzuzu, Zomba and Mangochi —
            every order ships from whichever station is closest to you.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-16 lg:px-10">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {deliveryStations.map((s) => (
            <div key={s.district} className="rounded-3xl border border-indigo-950/10 p-8">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-950">
                <MapPin className="h-5 w-5 text-gold-400" />
              </span>
              <h2 className="mt-5 font-display text-2xl text-indigo-950">{s.district}</h2>
              <p className="mt-2 text-sm text-indigo-950/60">{s.address}</p>
              <div className="mt-5 space-y-2 border-t border-indigo-950/10 pt-5">
                <p className="flex items-center gap-2 text-sm text-indigo-950/70">
                  <Clock className="h-4 w-4 text-gold-600" /> {s.leadTime}
                </p>
                <p className="flex items-center gap-2 text-sm text-indigo-950/70">
                  <Phone className="h-4 w-4 text-gold-600" /> {s.phone}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-16 rounded-3xl bg-stone-150 p-10 text-center">
          <h3 className="font-display text-2xl text-indigo-950">Outside these districts?</h3>
          <p className="mx-auto mt-3 max-w-md text-sm text-indigo-950/60">
            We still deliver — routed through the nearest station, with an extended lead time
            confirmed at checkout.
          </p>
        </div>
      </div>
    </div>
  );
}
