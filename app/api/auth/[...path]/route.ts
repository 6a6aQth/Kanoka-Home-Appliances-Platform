import { NextResponse } from "next/server";
import { getNeonAuth } from "@/lib/auth/neon";

type Params = { path: string[] };

function asPromiseParams(params: Params | Promise<Params>): Promise<Params> {
  return Promise.resolve(params);
}

export async function GET(request: Request, context: { params: Params | Promise<Params> }) {
  return handle("GET", request, context);
}
export async function POST(request: Request, context: { params: Params | Promise<Params> }) {
  return handle("POST", request, context);
}
export async function PUT(request: Request, context: { params: Params | Promise<Params> }) {
  return handle("PUT", request, context);
}
export async function PATCH(request: Request, context: { params: Params | Promise<Params> }) {
  return handle("PATCH", request, context);
}
export async function DELETE(request: Request, context: { params: Params | Promise<Params> }) {
  return handle("DELETE", request, context);
}

async function handle(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  request: Request,
  context: { params: Params | Promise<Params> }
) {
  const neon = getNeonAuth();
  if (!neon) {
    return NextResponse.json(
      { error: "Neon Auth is not configured. Set NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET." },
      { status: 503 }
    );
  }
  const handlers = neon.handler();
  const params = asPromiseParams(context.params);
  return handlers[method](request, { params });
}
