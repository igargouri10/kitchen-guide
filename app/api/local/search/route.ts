import { NextResponse } from "next/server";
import { LookupUnavailable, cleanTerm, searchNear } from "@/lib/kroger";

/** ?zip=85004&q=eggs → products found at the stores near that ZIP, with each store's price. */
export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const zip = u.get("zip") ?? "";
  const term = cleanTerm(u.get("q") ?? "");
  if (!/^\d{5}$/.test(zip) || !term) return NextResponse.json({ error: "Give a 5-digit ZIP and a grocery item." }, { status: 400 });
  try {
    const result = await searchNear(zip, term);
    return NextResponse.json(result, { headers: { "Cache-Control": "public, max-age=600, s-maxage=3600" } });
  } catch (e) {
    const msg = e instanceof LookupUnavailable ? e.message : "Search failed. Please try again.";
    return NextResponse.json({ error: msg }, { status: 503 });
  }
}
