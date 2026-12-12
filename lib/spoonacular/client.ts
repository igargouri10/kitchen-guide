/**
 * Live Spoonacular recipe search. Server-only: SPOONACULAR_API_KEY must never reach the browser.
 *
 * Spoonacular's terms let us keep only a recipe's id, title and image URL, so that is all this
 * returns (see mapResults). Every real API call first spends one unit of the daily call cap through
 * app.try_consume_spoonacular_call(); the route caches identical searches for a day.
 */
import { adminDb } from "../supabaseServer";
import { RESULT_COUNT, mapResults, type OnlineRecipe, type SearchParams } from "./schema";

const BASE = "https://api.spoonacular.com";
const TIMEOUT_MS = 6000;
/** Stop spending once Spoonacular says this few points are left, whatever our own counter says. */
const MIN_POINTS_LEFT = 3;

export type FailureKind = "quota" | "unavailable";
export class SpoonacularError extends Error {
  constructor(public kind: FailureKind, message: string) { super(message); }
}

/** UTC day the provider last told us the quota was gone; cleared when the day rolls over. */
let outOnDay: string | null = null;
const today = () => new Date().toISOString().slice(0, 10);
export function markQuotaOut() { outOnDay = today(); }
export function isQuotaOut() { return outOnDay === today(); }
export function resetQuotaFlag() { outOnDay = null; }

/** Reads `X-Api-Quota-Left` (points remaining today); null when absent or not a number. */
export function pointsLeft(h: Headers): number | null {
  const v = Number(h.get("x-api-quota-left"));
  return h.get("x-api-quota-left") !== null && Number.isFinite(v) ? v : null;
}

async function spendCall(): Promise<void> {
  if (isQuotaOut()) throw new SpoonacularError("quota", "Daily limit reached.");
  const db = adminDb();
  if (!db) throw new SpoonacularError("unavailable", "Online search is not set up on this server.");
  const { data, error } = await db.rpc("try_consume_spoonacular_call");
  if (error) throw new SpoonacularError("unavailable", "Online search is unavailable right now.");
  if (data !== true) throw new SpoonacularError("quota", "Daily limit reached.");
}

export async function searchRecipes(p: SearchParams): Promise<OnlineRecipe[]> {
  const key = process.env.SPOONACULAR_API_KEY;
  if (!key) throw new SpoonacularError("unavailable", "Online search is not set up on this server.");
  await spendCall();

  const qs = new URLSearchParams({ query: p.q, number: String(RESULT_COUNT) });
  if (p.cuisine) qs.set("cuisine", p.cuisine);
  let res: Response;
  try {
    // The key goes in a header, not the URL, so it never lands in a log line or error message.
    res = await fetch(`${BASE}/recipes/complexSearch?${qs}`, {
      headers: { "x-api-key": key, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new SpoonacularError("unavailable", "Online search did not answer.");
  }
  // 402: daily quota used up. 429: rate limited. Either way stop for the day (429 for this instance only).
  if (res.status === 402 || res.status === 429) { markQuotaOut(); throw new SpoonacularError("quota", "Daily limit reached."); }
  if (!res.ok) throw new SpoonacularError("unavailable", "Online search did not answer.");
  const left = pointsLeft(res.headers);
  if (left !== null && left < MIN_POINTS_LEFT) markQuotaOut();
  const json: unknown = await res.json().catch(() => null);
  return mapResults(json);
}
