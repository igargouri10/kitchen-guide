/**
 * Live Kroger API lookups for "prices near me". Server-only: it reads KROGER_CLIENT_ID /
 * KROGER_CLIENT_SECRET, which must never reach the browser (no NEXT_PUBLIC_ prefix).
 *
 * Every real API call first spends one unit of the shared daily quota through
 * app.try_consume_web_lookup(); results are cached for a day, so repeat searches are free.
 */
import { unstable_cache } from "next/cache";
import { adminDb } from "./supabaseServer";

const BASE = "https://api.kroger.com/v1";
const TIMEOUT_MS = 8000;
export const RADIUS_MILES = 10;
const PRODUCTS_PER_STORE = 24;
const DAY = 86400;

export class LookupUnavailable extends Error {}

import { MAX_STORES, mergeOffers, parseProducts, parseSize, parseStores, type LocalProduct, type LocalStore, type ParsedItem } from "./krogerParse";
import type { ShelfPrice } from "./plan";

export { cleanTerm, type LocalProduct, type LocalStore, type StoreOffer } from "./krogerParse";

// ------------------------------------------------------------------ HTTP

let token: { value: string; expires: number } | null = null;

async function getToken(): Promise<string> {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  const id = process.env.KROGER_CLIENT_ID;
  const secret = process.env.KROGER_CLIENT_SECRET;
  if (!id || !secret) throw new LookupUnavailable("Live store lookups are not set up on this server.");
  const res = await fetch(`${BASE}/connect/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials&scope=product.compact",
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new LookupUnavailable("Kroger sign-in failed.");
  const j = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: j.access_token, expires: Date.now() + j.expires_in * 1000 };
  return token.value;
}

async function spendQuota(): Promise<void> {
  const db = adminDb();
  if (!db) throw new LookupUnavailable("Live store lookups are not set up on this server.");
  const { data, error } = await db.rpc("try_consume_web_lookup");
  if (error || data !== true) throw new LookupUnavailable("Today’s live lookups are used up. Please try again tomorrow.");
}

async function krogerGet(path: string, params: Record<string, string>): Promise<{ data?: unknown[] }> {
  await spendQuota();
  const res = await fetch(`${BASE}${path}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${await getToken()}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 429) throw new LookupUnavailable("Kroger is busy right now. Please try again in a minute.");
  if (!res.ok) throw new LookupUnavailable("Kroger didn’t answer. Please try again.");
  return res.json();
}

// ------------------------------------------------------------------ cached lookups

export const storesNear = unstable_cache(
  async (zip: string): Promise<LocalStore[]> => {
    const j = await krogerGet("/locations", {
      "filter.zipCode.near": zip, "filter.radiusInMiles": String(RADIUS_MILES), "filter.limit": String(MAX_STORES),
    });
    return parseStores(Array.isArray(j.data) ? j.data : []);
  },
  ["kroger-stores-v1"], { revalidate: 7 * DAY },
);

const storeSearch = unstable_cache(
  async (storeId: string, term: string): Promise<ParsedItem[]> => {
    const j = await krogerGet("/products", {
      "filter.term": term, "filter.locationId": storeId, "filter.limit": String(PRODUCTS_PER_STORE),
    });
    return parseProducts(Array.isArray(j.data) ? j.data : []);
  },
  ["kroger-store-search-v1"], { revalidate: DAY },
);

/** Search one item at every store near a ZIP. */
export async function searchNear(zip: string, term: string): Promise<{ stores: LocalStore[]; products: LocalProduct[] }> {
  const stores = await storesNear(zip);
  const results = await Promise.allSettled(stores.map((s) => storeSearch(s.id, term)));
  const perStore = results.flatMap((r, i) => (r.status === "fulfilled" ? [{ storeId: stores[i].id, items: r.value }] : []));
  if (stores.length > 0 && perStore.length === 0) {
    const err = results.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
    throw err?.reason instanceof LookupUnavailable ? err.reason : new LookupUnavailable("Kroger didn’t answer. Please try again.");
  }
  return { stores, products: mergeOffers(perStore).slice(0, 30) };
}

const BATCH = 50; // Kroger accepts up to 50 product ids per call

/** Today's price at one store for every UPC asked for (3 calls for the whole grocery map). Cached a day. */
export const storeShelf = unstable_cache(
  async (storeId: string, upcs: string[]): Promise<Record<string, ShelfPrice>> => {
    const out: Record<string, ShelfPrice> = {};
    for (let i = 0; i < upcs.length; i += BATCH) {
      const j = await krogerGet("/products", {
        "filter.productId": upcs.slice(i, i + BATCH).join(","), "filter.locationId": storeId, "filter.limit": String(BATCH),
      });
      for (const p of parseProducts(Array.isArray(j.data) ? j.data : [])) {
        const size = parseSize(p.size);
        out[p.upc] = { price: p.price, sizeQty: size?.qty ?? null, sizeBase: size?.base ?? null };
      }
    }
    return out;
  },
  ["kroger-store-shelf-v1"], { revalidate: DAY },
);

