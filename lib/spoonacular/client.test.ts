import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("../supabaseServer", () => ({ adminDb: () => ({ rpc }) }));

import { SpoonacularError, isQuotaOut, pointsLeft, resetQuotaFlag, searchRecipes } from "./client";

const body = { results: [{ id: 9, title: "Soup", image: "https://img.spoonacular.com/recipes/9-312x231.jpg", summary: "dropped" }] };
const ok = (headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status: 200, headers });

beforeEach(() => {
  process.env.SPOONACULAR_API_KEY = "test-key";
  rpc.mockReset().mockResolvedValue({ data: true, error: null });
  resetQuotaFlag();
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("pointsLeft", () => {
  it("reads the quota header", () => {
    expect(pointsLeft(new Headers({ "x-api-quota-left": "48.95" }))).toBe(48.95);
    expect(pointsLeft(new Headers())).toBeNull();
    expect(pointsLeft(new Headers({ "x-api-quota-left": "abc" }))).toBeNull();
  });
});

describe("searchRecipes", () => {
  it("spends one counted call, sends the key in a header, and maps the response", async () => {
    const f = vi.fn().mockResolvedValue(ok({ "x-api-quota-left": "40" }));
    vi.stubGlobal("fetch", f);
    const out = await searchRecipes({ q: "soup", cuisine: "French" });
    expect(rpc).toHaveBeenCalledWith("try_consume_spoonacular_call");
    const [url, init] = f.mock.calls[0];
    expect(String(url)).not.toContain("test-key");
    expect(String(url)).toContain("query=soup");
    expect(String(url)).toContain("cuisine=French");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("test-key");
    expect(out).toEqual([{ id: 9, title: "Soup", imageUrl: "https://img.spoonacular.com/recipes/9-312x231.jpg", url: "https://spoonacular.com/recipes/soup-9" }]);
  });

  it("refuses without calling Spoonacular once the daily cap is reached", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    await expect(searchRecipes({ q: "soup" })).rejects.toMatchObject({ kind: "quota" });
    expect(f).not.toHaveBeenCalled();
  });

  it("treats a counter error as unavailable and does not call Spoonacular", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "function does not exist" } });
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    await expect(searchRecipes({ q: "soup" })).rejects.toMatchObject({ kind: "unavailable" });
    expect(f).not.toHaveBeenCalled();
  });

  it("fails without a key and does not spend a call", async () => {
    delete process.env.SPOONACULAR_API_KEY;
    await expect(searchRecipes({ q: "soup" })).rejects.toBeInstanceOf(SpoonacularError);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("stops for the day after a 402", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 402 })));
    await expect(searchRecipes({ q: "soup" })).rejects.toMatchObject({ kind: "quota" });
    expect(isQuotaOut()).toBe(true);
    rpc.mockClear();
    await expect(searchRecipes({ q: "other" })).rejects.toMatchObject({ kind: "quota" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("stops for the day when the provider reports almost no points left", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok({ "x-api-quota-left": "1.2" })));
    await searchRecipes({ q: "soup" });
    expect(isQuotaOut()).toBe(true);
  });

  it("maps network failures and server errors to unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("boom")));
    await expect(searchRecipes({ q: "soup" })).rejects.toMatchObject({ kind: "unavailable" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("x", { status: 500 })));
    await expect(searchRecipes({ q: "soup" })).rejects.toMatchObject({ kind: "unavailable" });
  });
});
