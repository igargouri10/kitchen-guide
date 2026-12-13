import { NextResponse } from "next/server";
import { LookupUnavailable, storeShelf } from "@/lib/kroger";
import { GROCERY } from "@/lib/planData";
import { clientIp, rateLimit } from "@/lib/rateLimit";

// Every UPC the grocery map uses, sorted so the cache key is stable.
const UPCS = [...new Set(Object.values(GROCERY).map((e) => e.upc).filter((x): x is string => !!x))].sort();

/** ?store=01600587 → today's price at that store for every ingredient we map to a product. */
export async function GET(req: Request) {
  const rl = rateLimit(`local:${clientIp(req)}`, 10, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Wait a minute and try again.", code: "rate" }, { status: 429, headers: { "Retry-After": String(rl.retryAfter) } });
  const store = new URL(req.url).searchParams.get("store") ?? "";
  if (!/^\d{8}$/.test(store)) return NextResponse.json({ error: "Give a store id." }, { status: 400 });
  try {
    const shelf = await storeShelf(store, UPCS);
    return NextResponse.json({ shelf }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=21600" } });
  } catch (e) {
    const msg = e instanceof LookupUnavailable ? e.message : "Store prices are unavailable right now.";
    return NextResponse.json({ error: msg }, { status: 503 });
  }
}
