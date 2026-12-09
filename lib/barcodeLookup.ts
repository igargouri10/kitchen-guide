import { sameGtin } from "./barcode";

/**
 * Server-side barcode lookup. Open Food Facts first (data is ODbL: shown live, never stored),
 * then USDA FoodData Central branded foods (CC0). Nothing here is cached or saved.
 */

export interface Product {
  source: "off" | "usda";
  name: string;
  brand: string | null;
  /** Package size as printed, e.g. "1 gal" or "500 g". */
  quantity: string | null;
  imageUrl: string | null;
}

export class UpstreamError extends Error {}

const TIMEOUT_MS = 4000;
// Descriptive, no personal details; Open Food Facts asks apps to identify themselves.
const USER_AGENT = "KitchenGuide/0.1 (recipe and pantry demo app; barcode lookup)";
const OFF_IMAGE_HOSTS = new Set(["images.openfoodfacts.org", "images.openfoodfacts.net"]);

type Fetch = typeof fetch;

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : null);

function safeOffImage(v: unknown): string | null {
  const s = str(v);
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" && OFF_IMAGE_HOSTS.has(u.hostname) ? u.toString() : null;
  } catch { return null; }
}

async function getJson(fetchImpl: Fetch, url: string, headers: Record<string, string>): Promise<{ status: number; body: unknown }> {
  let res: Response;
  try {
    res = await fetchImpl(url, { headers, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new UpstreamError("timeout or network error");
  }
  if (res.status === 404) return { status: 404, body: null };
  if (!res.ok) throw new UpstreamError(`HTTP ${res.status}`);
  try { return { status: res.status, body: await res.json() }; } catch { throw new UpstreamError("bad JSON"); }
}

export async function lookupOff(code: string, fetchImpl: Fetch = fetch): Promise<Product | null> {
  const fields = "product_name,brands,quantity,image_front_small_url";
  const { body } = await getJson(
    fetchImpl,
    `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${fields}`,
    { "User-Agent": USER_AGENT, Accept: "application/json" },
  );
  const b = body as { status?: number; product?: Record<string, unknown> } | null;
  if (!b || b.status !== 1 || !b.product) return null;
  const name = str(b.product.product_name);
  if (!name) return null;
  return {
    source: "off",
    name,
    brand: str(b.product.brands)?.split(",")[0].trim() ?? null,
    quantity: str(b.product.quantity),
    imageUrl: safeOffImage(b.product.image_front_small_url),
  };
}

export async function lookupUsda(code: string, apiKey: string, fetchImpl: Fetch = fetch): Promise<Product | null> {
  const url = `https://api.nal.usda.gov/fdc/v1/foods/search?query=${encodeURIComponent(code)}&dataType=Branded&pageSize=5`;
  const { body } = await getJson(fetchImpl, url, { "X-Api-Key": apiKey, "User-Agent": USER_AGENT, Accept: "application/json" });
  const foods = (body as { foods?: Array<Record<string, unknown>> } | null)?.foods;
  if (!Array.isArray(foods)) return null;
  // The search is free text, so keep only an exact GTIN match.
  const hit = foods.find((f) => typeof f.gtinUpc === "string" && sameGtin(f.gtinUpc, code));
  const name = hit && str(hit.description);
  if (!hit || !name) return null;
  return {
    source: "usda",
    name,
    brand: str(hit.brandName) ?? str(hit.brandOwner),
    quantity: str(hit.packageWeight),
    imageUrl: null,
  };
}

/** OFF, then USDA. Throws UpstreamError only when every source that was tried failed. */
export async function lookupBarcode(
  code: string,
  opts: { usdaKey?: string; fetchImpl?: Fetch } = {},
): Promise<Product | null> {
  const f = opts.fetchImpl ?? fetch;
  let failures = 0;
  let tried = 0;
  tried++;
  try {
    const p = await lookupOff(code, f);
    if (p) return p;
  } catch (e) {
    if (!(e instanceof UpstreamError)) throw e;
    failures++;
  }
  if (opts.usdaKey) {
    tried++;
    try {
      const p = await lookupUsda(code, opts.usdaKey, f);
      if (p) return p;
    } catch (e) {
      if (!(e instanceof UpstreamError)) throw e;
      failures++;
    }
  }
  if (failures === tried) throw new UpstreamError("all sources failed");
  return null;
}
