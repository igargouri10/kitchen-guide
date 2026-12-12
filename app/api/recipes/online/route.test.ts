import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabaseServer", () => ({ adminDb: () => ({ rpc }) }));
// Outside Next there is no incremental cache; keep a simple in-memory one so the cache behaviour is testable.
vi.mock("next/cache", () => ({
  unstable_cache: <A extends unknown[], R>(fn: (...a: A) => Promise<R>) => {
    const store = new Map<string, R>();
    return async (...a: A) => {
      const k = JSON.stringify(a);
      if (!store.has(k)) store.set(k, await fn(...a));
      return store.get(k) as R;
    };
  },
}));

import { GET } from "./route";
import { resetQuotaFlag } from "@/lib/spoonacular/client";
import { resetRateLimits } from "@/lib/rateLimit";

const upstream = { results: [{ id: 5, title: "Pad Thai", image: "https://img.spoonacular.com/recipes/5-312x231.jpg", extendedIngredients: ["x"] }] };
const call = (qs: string, ip = "1.1.1.1") =>
  GET(new Request(`http://localhost/api/recipes/online?${qs}`, { headers: { "x-forwarded-for": ip } }));

beforeEach(() => {
  process.env.SPOONACULAR_API_KEY = "test-key";
  rpc.mockReset().mockResolvedValue({ data: true, error: null });
  resetQuotaFlag();
  resetRateLimits();
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response(JSON.stringify(upstream), { status: 200 })));
});

describe("GET /api/recipes/online", () => {
  it("returns only id, title, image and link", async () => {
    const res = await call("q=pad+thai&cuisine=Thai");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      results: [{ id: 5, title: "Pad Thai", imageUrl: "https://img.spoonacular.com/recipes/5-312x231.jpg", url: "https://spoonacular.com/recipes/pad-thai-5" }],
    });
  });

  it("rejects bad input without spending anything", async () => {
    for (const qs of ["", "q=a", "q=" + "x".repeat(61), "q=soup&cuisine=Klingon", "q=a%3Db"]) {
      const res = await call(qs);
      expect(res.status, qs).toBe(400);
    }
    expect(rpc).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("serves a repeated search from cache for one point", async () => {
    await call("q=Burrito");
    await call("q=%20burrito%20");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("returns a friendly quota message when the cap is reached", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const res = await call("q=curry");
    expect(res.status).toBe(503);
    const j = await res.json();
    expect(j.code).toBe("quota");
    expect(j.error).toMatch(/our own recipes still work/i);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not cache failures", async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("x", { status: 500 }));
    expect((await call("q=ramen")).status).toBe(503);
    expect((await call("q=ramen")).status).toBe(200);
  });

  it("rate limits per IP", async () => {
    for (let i = 0; i < 10; i++) expect((await call(`q=pasta${i}`)).status).toBe(200);
    const res = await call("q=pasta-extra");
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBeTruthy();
    expect((await call("q=pasta", "2.2.2.2")).status).toBe(200);
  });

  it("never leaks the key", async () => {
    const res = await call("q=soup");
    expect(JSON.stringify(await res.json())).not.toContain("test-key");
  });
});
