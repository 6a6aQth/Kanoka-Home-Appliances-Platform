import { NextResponse } from "next/server";
import { listProducts, parseBoolQuery } from "@/lib/catalogue";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    const products = await listProducts({
      category: url.searchParams.get("category") ?? undefined,
      brand: url.searchParams.get("brand") ?? undefined,
      featured: parseBoolQuery(url.searchParams.get("featured")),
      newArrival: parseBoolQuery(url.searchParams.get("newArrival")),
    });
    return NextResponse.json(products);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Catalogue unavailable";
    const status = message.includes("DATABASE_URL") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
