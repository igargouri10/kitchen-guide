import { NextResponse } from "next/server";
import { validateBarcode } from "@/lib/barcode";
import { UpstreamError, lookupBarcode } from "@/lib/barcodeLookup";
import { clientIp, rateLimit } from "@/lib/rateLimit";

const LIMIT = 30; // lookups per IP per minute
const WINDOW_MS = 60_000;

/** GET /api/barcode/5449000000996 → { found, product? }. The product is returned, never stored. */
export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const rl = rateLimit(`barcode:${clientIp(req)}`, LIMIT, WINDOW_MS);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Too many lookups. Wait a minute and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } },
    );
  }
  const { code: raw } = await ctx.params;
  const check = validateBarcode(raw);
  if (!check.ok) return NextResponse.json({ error: check.reason }, { status: 400 });

  try {
    const product = await lookupBarcode(check.code, { usdaKey: process.env.USDA_FDC_API_KEY });
    // Short, private cache: repeat scans of the same item don't re-hit the sources.
    const headers = { "Cache-Control": "private, max-age=300" };
    return product
      ? NextResponse.json({ found: true, code: check.code, product }, { headers })
      : NextResponse.json({ found: false, code: check.code }, { headers });
  } catch (e) {
    if (e instanceof UpstreamError) {
      return NextResponse.json({ error: "Product lookup is unavailable right now. You can pick the ingredient yourself." }, { status: 503 });
    }
    throw e;
  }
}
