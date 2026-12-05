/**
 * ZIP ↔ city, via the free Zippopotam.us service (server-side, cached for 30 days).
 * Only the ZIP or city a visitor types is sent; nothing else about them.
 */
import { unstable_cache } from "next/cache";

export interface Place { zip: string; city: string; state: string }

const BASE = "https://api.zippopotam.us/us";
const MONTH = 30 * 86400;

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => (typeof x === "object" && x !== null ? (x as Obj) : {});

async function get(path: string): Promise<Obj | null> {
  const res = await fetch(`${BASE}/${path}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("place lookup failed");
  return obj(await res.json());
}

/** City and state for a ZIP code, or null if the ZIP doesn't exist. */
export const placeForZip = unstable_cache(async (zip: string): Promise<Place | null> => {
  if (!/^\d{5}$/.test(zip)) return null;
  const j = await get(zip);
  const p = obj((Array.isArray(j?.places) ? j.places : [])[0]);
  const city = String(p["place name"] ?? "");
  const state = String(p["state abbreviation"] ?? "");
  return city && /^[A-Z]{2}$/.test(state) ? { zip, city, state } : null;
}, ["place-zip-v1"], { revalidate: MONTH });

/** A central ZIP for a city: the one nearest the middle of all the city's ZIP codes. */
export const placeForCity = unstable_cache(async (state: string, city: string): Promise<Place | null> => {
  const st = state.toUpperCase();
  const c = city.trim().replace(/\s+/g, " ");
  if (!/^[A-Z]{2}$/.test(st) || !/^[A-Za-z .'-]{2,40}$/.test(c)) return null;
  const j = await get(`${st.toLowerCase()}/${encodeURIComponent(c.toLowerCase())}`);
  const places = (Array.isArray(j?.places) ? j.places : []).map(obj)
    .map((p) => ({ zip: String(p["post code"] ?? ""), lat: Number(p.latitude), lon: Number(p.longitude), name: String(p["place name"] ?? "") }))
    .filter((p) => /^\d{5}$/.test(p.zip) && Number.isFinite(p.lat) && Number.isFinite(p.lon));
  if (places.length === 0) return null;
  const lat = places.reduce((s, p) => s + p.lat, 0) / places.length;
  const lon = places.reduce((s, p) => s + p.lon, 0) / places.length;
  const mid = places.reduce((best, p) =>
    (p.lat - lat) ** 2 + (p.lon - lon) ** 2 < (best.lat - lat) ** 2 + (best.lon - lon) ** 2 ? p : best);
  return { zip: mid.zip, city: String(j?.["place name"] ?? mid.name), state: st };
}, ["place-city-v1"], { revalidate: MONTH });

export const STATES: Array<[string, string]> = [
  ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"], ["CA", "California"], ["CO", "Colorado"],
  ["CT", "Connecticut"], ["DE", "Delaware"], ["DC", "District of Columbia"], ["FL", "Florida"], ["GA", "Georgia"],
  ["HI", "Hawaii"], ["ID", "Idaho"], ["IL", "Illinois"], ["IN", "Indiana"], ["IA", "Iowa"], ["KS", "Kansas"],
  ["KY", "Kentucky"], ["LA", "Louisiana"], ["ME", "Maine"], ["MD", "Maryland"], ["MA", "Massachusetts"],
  ["MI", "Michigan"], ["MN", "Minnesota"], ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"],
  ["NE", "Nebraska"], ["NV", "Nevada"], ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"],
  ["NY", "New York"], ["NC", "North Carolina"], ["ND", "North Dakota"], ["OH", "Ohio"], ["OK", "Oklahoma"],
  ["OR", "Oregon"], ["PA", "Pennsylvania"], ["RI", "Rhode Island"], ["SC", "South Carolina"], ["SD", "South Dakota"],
  ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["VT", "Vermont"], ["VA", "Virginia"], ["WA", "Washington"],
  ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"],
];
