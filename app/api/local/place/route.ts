import { NextResponse } from "next/server";
import { placeForCity, placeForZip } from "@/lib/places";
import { LookupUnavailable, storesNear } from "@/lib/kroger";
import { clientIp, rateLimit } from "@/lib/rateLimit";

/** ?zip=85004 or ?state=AZ&city=Phoenix → the place and the Kroger-family stores near it. */
export async function GET(req: Request) {
  const rl = rateLimit(`local:${clientIp(req)}`, 10, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Wait a minute and try again.", code: "rate" }, { status: 429, headers: { "Retry-After": String(rl.retryAfter) } });
  const u = new URL(req.url).searchParams;
  try {
    const zip = u.get("zip");
    const place = zip ? await placeForZip(zip) : await placeForCity(u.get("state") ?? "", u.get("city") ?? "");
    if (!place) return NextResponse.json({ error: zip ? "We couldn’t find that ZIP code." : "We couldn’t find that city in that state." }, { status: 404 });
    const stores = await storesNear(place.zip);
    return NextResponse.json({ place, stores }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
  } catch (e) {
    const msg = e instanceof LookupUnavailable ? e.message : "Location lookup failed. Please try again.";
    return NextResponse.json({ error: msg }, { status: 503 });
  }
}
