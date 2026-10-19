import { NextResponse } from "next/server";
import { getOptionalCustomer } from "@/lib/auth/customer";
import { isAdminGuard, requireAdmin } from "@/lib/auth/require-admin";
import { getOrderDetail } from "@/lib/orders";
import { parseOrderKey } from "@/lib/order-number";

export const dynamic = "force-dynamic";

type RouteCtx = { params: { id: string } };

export async function GET(request: Request, { params }: RouteCtx) {
  if (!parseOrderKey(params.id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const detail = await getOrderDetail(params.id);
  if (!detail) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const customer = await getOptionalCustomer();
  if (customer) {
    if (detail.userId !== customer.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  } else {
    const admin = await requireAdmin();
    if (!isAdminGuard(admin)) return admin;
  }

  const url = new URL(request.url);
  const kind = url.searchParams.get("kind");
  if (kind !== "proof" && kind !== "collection") {
    return NextResponse.json({ error: "Unknown file" }, { status: 400 });
  }
  const fileUrl = kind === "proof" ? detail.latestProof?.imageUrl : detail.collectionImageUrl;
  if (!fileUrl) return NextResponse.json({ error: "File not found" }, { status: 404 });

  const upstream = await fetch(fileUrl);
  if (!upstream.ok || !upstream.body) {
    return NextResponse.json({ error: "Could not open the file" }, { status: 502 });
  }
  const disposition = url.searchParams.get("disposition") === "attachment" ? "attachment" : "inline";
  const ext = fileUrl.split("?")[0]?.split(".").pop()?.toLowerCase() ?? "";
  const safeExt = /^[a-z0-9]{2,5}$/.test(ext) ? ext : "jpg";
  const filename = kind === "proof" ? `proof-of-payment.${safeExt}` : `collection-photo.${safeExt}`;
  const contentType = upstream.headers.get("content-type") ?? "application/octet-stream";
  return new NextResponse(upstream.body, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `${disposition}; filename="${filename}"`,
      "Cache-Control": "private, max-age=60",
    },
  });
}
