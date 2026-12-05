/** Pure parsing of Kroger API responses (no I/O), shared by lib/kroger.ts and tests. */

export const MAX_STORES = 8;

// Kroger returns banner codes ("FRYS", "KINGSOOPERS"); show the names shoppers know.
// Same table as pipeline/ingest_kroger.py.
const BANNERS: Record<string, string> = {
  KROGER: "Kroger", RALPHS: "Ralphs", KINGSOOPERS: "King Soopers", FRED: "Fred Meyer",
  FREDMEYER: "Fred Meyer", SMITHS: "Smith's", FRYS: "Fry's", QFC: "QFC",
  HART: "Harris Teeter", HARRISTEETER: "Harris Teeter", PICKNSAVE: "Pick 'n Save",
  METROMARKET: "Metro Market", MARIANOS: "Mariano's", DILLONS: "Dillons", BAKERS: "Baker's",
  CITYMARKET: "City Market", GERBES: "Gerbes", JAYC: "JayC", PAYLESS: "Pay Less",
  FOOD4LESS: "Food 4 Less", FOODSCO: "Foods Co",
};

export function bannerName(code: unknown): string {
  const key = String(code || "KROGER").toUpperCase().replace(/\s+/g, "");
  return BANNERS[key] ?? key.charAt(0) + key.slice(1).toLowerCase();
}

const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

export interface LocalStore {
  id: string;
  banner: string;
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
}

export interface StoreOffer {
  storeId: string;
  price: number;
  regular: number;
  isPromo: boolean;
}

export interface LocalProduct {
  upc: string;
  name: string;
  brand: string | null;
  size: string | null;
  image: string | null;
  offers: StoreOffer[];
}


type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => (typeof x === "object" && x !== null ? (x as Obj) : {});
const str = (x: unknown): string => (typeof x === "string" ? x : "");

export function parseStores(data: unknown[]): LocalStore[] {
  return data.slice(0, MAX_STORES).flatMap((l) => {
    const loc = obj(l);
    const a = obj(loc.address);
    const id = str(loc.locationId);
    if (!/^\w{1,20}$/.test(id)) return [];
    const banner = bannerName(loc.chain);
    // "Fry's Food And Drug - 30th St Thomas" → "30th St Thomas"
    const name = str(loc.name).split(" - ").slice(1).join(" - ") || banner;
    return [{
      id, banner, name,
      address: titleCase(str(a.addressLine1)),
      city: titleCase(str(a.city)),
      state: str(a.state).toUpperCase(),
      zip: str(a.zipCode).slice(0, 5),
    }];
  });
}

export interface ParsedItem { upc: string; name: string; brand: string | null; size: string | null; image: string | null; price: number; regular: number; isPromo: boolean }

export function parseProducts(data: unknown[]): ParsedItem[] {
  const seen = new Set<string>();
  return data.flatMap((p) => {
    const prod = obj(p);
    const upc = str(prod.upc);
    const item = obj((Array.isArray(prod.items) ? prod.items : [])[0]);
    const price = obj(item.price);
    const regular = Number(price.regular) || 0;
    const promo = Number(price.promo) || 0;
    if (!/^\d{8,14}$/.test(upc) || seen.has(upc) || regular <= 0) return [];
    seen.add(upc);
    const front = (Array.isArray(prod.images) ? prod.images : []).map(obj).find((i) => i.perspective === "front");
    const medium = (Array.isArray(front?.sizes) ? front.sizes : []).map(obj).find((s) => s.size === "medium");
    const image = str(medium?.url);
    const isPromo = promo > 0 && promo < regular;
    return [{
      upc,
      name: str(prod.description).slice(0, 200),
      brand: str(prod.brand) || null,
      size: str(item.size) || null,
      image: image.startsWith("https://www.kroger.com/") ? image : null,
      price: isPromo ? promo : regular,
      regular,
      isPromo,
    }];
  });
}

/** Merge each store's results by UPC; products sold in more stores, then cheaper, come first. */
export function mergeOffers(perStore: Array<{ storeId: string; items: ParsedItem[] }>): LocalProduct[] {
  const byUpc = new Map<string, LocalProduct>();
  const firstSeen = new Map<string, number>();
  perStore.forEach(({ storeId, items }) => items.forEach((it, rank) => {
    const p = byUpc.get(it.upc) ?? { upc: it.upc, name: it.name, brand: it.brand, size: it.size, image: it.image, offers: [] };
    p.offers.push({ storeId, price: it.price, regular: it.regular, isPromo: it.isPromo });
    byUpc.set(it.upc, p);
    firstSeen.set(it.upc, Math.min(firstSeen.get(it.upc) ?? rank, rank));
  }));
  for (const p of byUpc.values()) p.offers.sort((a, b) => a.price - b.price);
  // Kroger's own relevance order (best rank in any store) first, then wider availability.
  return [...byUpc.values()].sort((a, b) =>
    (firstSeen.get(a.upc)! - firstSeen.get(b.upc)!) || (b.offers.length - a.offers.length));
}

/** Normalised search term, or null if it isn't a reasonable grocery search. */
export function cleanTerm(q: string): string | null {
  const t = q.trim().toLowerCase().replace(/\s+/g, " ");
  return /^[a-z0-9 '&-]{2,40}$/.test(t) ? t : null;
}

// ------------------------------------------------------------------ pack sizes

// Same rules as dbt/models/staging/stg_kroger__prices.sql: "16 oz", "1/2 gal", "12 ct".
const SIZE = /^\s*(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?\s*(fl\.?\s?oz|oz|lbs?|gal|qt|pt|ml|ltr|lt|l|kg|g|ct|count|each|dozen|dz)\b/;
const FACTOR: Record<string, [number, "g" | "ml" | "each"]> = {
  oz: [28.3495, "g"], lb: [453.592, "g"], lbs: [453.592, "g"], g: [1, "g"], kg: [1000, "g"],
  gal: [3785.41, "ml"], qt: [946.353, "ml"], pt: [473.176, "ml"], ml: [1, "ml"], l: [1000, "ml"], lt: [1000, "ml"], ltr: [1000, "ml"],
  ct: [1, "each"], count: [1, "each"], each: [1, "each"], dozen: [12, "each"], dz: [12, "each"],
};

/** A shelf size label in grams, millilitres or items; null when it can't be read. */
export function parseSize(size: string | null): { qty: number; base: "g" | "ml" | "each" } | null {
  const m = SIZE.exec((size ?? "").toLowerCase());
  if (!m) return null;
  const n = Number(m[1]) / (m[2] ? Number(m[2]) : 1);
  const [f, base] = m[3].startsWith("fl") ? [29.5735, "ml" as const] : FACTOR[m[3]];
  const qty = Math.round(n * f * 1000) / 1000;
  return qty > 0 ? { qty, base } : null;
}
