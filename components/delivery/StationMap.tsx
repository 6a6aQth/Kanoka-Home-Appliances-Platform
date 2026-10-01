import { mapsEmbedSrc } from "@/lib/maps-url";

export function StationMap({ mapsUrl, label }: { mapsUrl: string; label: string }) {
  return (
    <iframe
      title={`Map of ${label}`}
      src={mapsEmbedSrc(mapsUrl, label)}
      className="h-52 w-full bg-stone-150"
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
    />
  );
}

export function StationMapLink({
  mapsUrl,
  className,
}: {
  mapsUrl: string;
  className?: string;
}) {
  return (
    <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className={className}>
      Open in Google Maps
    </a>
  );
}
