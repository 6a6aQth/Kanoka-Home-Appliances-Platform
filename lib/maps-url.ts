const MAPS_HOSTS = new Set(["google.com", "maps.google.com", "maps.app.goo.gl", "goo.gl"]);

export function isGoogleMapsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    return MAPS_HOSTS.has(host);
  } catch {
    return false;
  }
}

/** iframe src for a stored Google Maps link. Short links fall back to the place label. */
export function mapsEmbedSrc(mapsUrl: string, label: string): string {
  try {
    const url = new URL(mapsUrl);
    if (url.pathname.includes("/embed") || url.searchParams.get("output") === "embed") {
      return mapsUrl;
    }
    const query = url.searchParams.get("query") ?? url.searchParams.get("q");
    if (query) {
      return `https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed&z=16`;
    }
  } catch {
    /* use the place label */
  }
  return `https://www.google.com/maps?q=${encodeURIComponent(label)}&output=embed&z=16`;
}
