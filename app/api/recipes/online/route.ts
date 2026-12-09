import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { SpoonacularError, searchRecipes } from "@/lib/spoonacular/client";
import { normalizeQuery, searchParamsSchema, type OnlineRecipe, type SearchParams } from "@/lib/spoonacular/schema";
import { clientIp, rateLimit } from "@/lib/rateLimit";

const LIMIT = 10; // searches per IP per minute
const WINDOW_MS = 60_000;
const DAY = 86400;

/**
 * Identical searches share one cache entry for a day, so repeats cost no points. Only id, title and
 * image URL are kept, which Spoonacular's terms allow us to store. Failures are thrown, so never cached.
 */
const cachedSearch = unstable_cache(
  (q: string, cuisine: string) => searchRecipes({ q, cuisine: (cuisine || undefined) as SearchParams["cuisine"] }),
  ["spoonacular-search-v1"], { revalidate: DAY },
);

/** GET /api/recipes/online?q=pasta&cuisine=Italian → { results: OnlineRecipe[] }, or { error, code }. */
export async function GET(req: Request) {
  const rl = rateLimit(`spoon:${clientIp(req)}`, LIMIT, WINDOW_MS);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Too many searches. Wait a minute and try again.", code: "rate" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } },
    );
  }
  const u = new URL(req.url).searchParams;
  const parsed = searchParamsSchema.safeParse({ q: u.get("q") ?? "", cuisine: u.get("cuisine") || undefined });
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your search.", code: "invalid" }, { status: 400 });
  }
  const { q, cuisine } = parsed.data;
  try {
    const results: OnlineRecipe[] = await cachedSearch(normalizeQuery(q), cuisine ?? "");
    return NextResponse.json({ results }, { headers: { "Cache-Control": "public, max-age=600, s-maxage=3600" } });
  } catch (e) {
    if (e instanceof SpoonacularError && e.kind === "quota") {
      return NextResponse.json(
        { error: "Online recipe search has reached its daily limit. Our own recipes still work, and online search comes back tomorrow.", code: "quota" },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json({ error: "Online recipe search is unavailable right now. Please try again later.", code: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
