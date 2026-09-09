import { NextResponse } from "next/server";
import { notImplementedForCustomer } from "@/lib/auth/not-implemented";

export async function GET() {
  return NextResponse.json({ error: "Not implemented" }, { status: 501 });
}

export async function POST() {
  return notImplementedForCustomer();
}
