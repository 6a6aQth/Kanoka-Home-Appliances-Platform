import { NextResponse } from "next/server";
import { getProductBySlug } from "@/lib/catalogue";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: { slug: string } }) {
  try {
    const product = await getProductBySlug(params.slug);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    return NextResponse.json({
      ...product,
      reviewsSummary: { rating: product.rating, reviewCount: product.reviewCount },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Catalogue unavailable";
    const status = message.includes("DATABASE_URL") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
