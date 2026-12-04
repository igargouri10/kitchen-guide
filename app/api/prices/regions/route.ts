import { NextResponse } from "next/server";
import { regionPrices } from "@/lib/prices";

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("product") ?? "";
  const rows = await regionPrices(id);
  return NextResponse.json(rows, { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } });
}
