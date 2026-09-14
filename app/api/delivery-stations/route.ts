import { NextResponse } from "next/server";
import { listDeliveryStations } from "@/lib/catalogue";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await listDeliveryStations());
  } catch (err) {
    const message = err instanceof Error ? err.message : "Catalogue unavailable";
    const status = message.includes("DATABASE_URL") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
