import { NextResponse } from "next/server";
import { searchProducts } from "@/lib/prices";

// Server-side proxy: the browser never calls Supabase directly for prices.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const items = await searchProducts(q);
  return NextResponse.json(items, { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } });
}
