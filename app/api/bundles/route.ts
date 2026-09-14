import { NextResponse } from "next/server";
import { listBundles } from "@/lib/catalogue";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await listBundles();
    return NextResponse.json(
      rows.map((b) => ({
        id: b.id,
        slug: b.slug,
        name: b.name,
        tagline: b.tagline,
        icon: b.icon,
        audience: b.audience,
        bundle_price_mwk: b.bundlePrice,
        productIds: b.productIds,
      }))
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Catalogue unavailable";
    const status = message.includes("DATABASE_URL") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
