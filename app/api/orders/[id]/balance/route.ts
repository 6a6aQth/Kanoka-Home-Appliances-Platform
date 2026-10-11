import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Retired in 21.0. The balance is an uploaded proof, not a Direct Charge. */
export async function POST() {
  return NextResponse.json(
    { error: "The balance is a proof of payment uploaded on the order, not a mobile-money charge." },
    { status: 410 }
  );
}
