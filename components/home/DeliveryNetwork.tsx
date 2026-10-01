import { MapPin } from "lucide-react";
import { StationMapLink } from "@/components/delivery/StationMap";
import type { DeliveryStation } from "@/lib/types";

export default function DeliveryNetwork({ stations = [] }: { stations: DeliveryStation[] }) {
  return (
    <section className="mx-auto max-w-7xl px-6 py-24 lg:px-10">
      <div className="mb-14 max-w-xl">
        <p className="eyebrow text-gold-600">Collection stations</p>
        <h2 className="mt-3 font-display text-3xl text-indigo-950 sm:text-4xl">Four stations, one place to collect</h2>
        <p className="mt-4 text-indigo-950/60">
          Orders are collected from the station for your district — Lilongwe, Blantyre, Mzuzu, or Mangochi.
        </p>
      </div>

      <div className="relative">
        <div className="absolute left-0 right-0 top-1/2 hidden h-px -translate-y-1/2 bg-gradient-to-r from-transparent via-gold-500/40 to-transparent md:block" />
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 md:grid-cols-4">
          {stations.map((s, i) => (
            <div key={s.district} className="relative flex flex-col items-center text-center">
              <span className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full bg-indigo-950 shadow-plinth">
                <MapPin className="h-5 w-5 text-gold-400" />
              </span>
              <p className="mt-5 font-display text-lg text-indigo-950">{s.district}</p>
              <p className="mt-3 text-xs text-indigo-950/50">{s.address}</p>
              <StationMapLink mapsUrl={s.mapsUrl} className="mt-3 text-xs text-gold-700 hover:text-gold-600" />
              <span className="mt-3 eyebrow text-indigo-950/30">Station {String(i + 1).padStart(2, "0")}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
