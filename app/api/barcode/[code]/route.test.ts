import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/rateLimit";
import { GET } from "./route";

const COKE = "5449000000996";
const call = (code: string, ip = "1.2.3.4") =>
  GET(new Request(`http://localhost/api/barcode/${code}`, { headers: { "x-forwarded-for": ip } }), { params: Promise.resolve({ code }) });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const OFF_HIT = {
  status: 1,
  product: {
    product_name: "Coca-Cola", brands: "Coca-Cola,Other", quantity: "330 ml",
    image_front_small_url: "https://images.openfoodfacts.org/images/products/544/front.200.jpg",
  },
};

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  resetRateLimits();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("USDA_FDC_API_KEY", "test-key");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("GET /api/barcode/[code]", () => {
  it("rejects a bad code without calling any source", async () => {
    for (const bad of ["abc", "123", "5449000000995"]) {
      const res = await call(bad);
      expect(res.status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns the Open Food Facts product with a descriptive User-Agent and no key", async () => {
    fetchMock.mockResolvedValueOnce(json(OFF_HIT));
    const res = await call(COKE);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, max-age=300");
    expect(await res.json()).toEqual({
      found: true, code: COKE,
      product: { source: "off", name: "Coca-Cola", brand: "Coca-Cola", quantity: "330 ml", imageUrl: "https://images.openfoodfacts.org/images/products/544/front.200.jpg" },
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain(`openfoodfacts.org/api/v2/product/${COKE}.json`);
    expect(init.headers["User-Agent"]).toMatch(/^KitchenGuide\//);
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("drops image URLs that are not from Open Food Facts", async () => {
    fetchMock.mockResolvedValueOnce(json({ status: 1, product: { ...OFF_HIT.product, image_front_small_url: "https://evil.example/x.jpg" } }));
    const body = await (await call(COKE)).json();
    expect(body.product.imageUrl).toBeNull();
  });

  it("falls back to USDA by GTIN, keeping the key in a header, and ignores non-matching hits", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ status: 0 }))
      .mockResolvedValueOnce(json({
        foods: [
          { description: "WRONG ITEM", gtinUpc: "000000000017", brandName: "X" },
          { description: "WHOLE MILK", gtinUpc: "0036000291452", brandOwner: "Kroger Co.", packageWeight: "1 gal" },
        ],
      }));
    const res = await call("036000291452");
    expect(await res.json()).toEqual({
      found: true, code: "036000291452",
      product: { source: "usda", name: "WHOLE MILK", brand: "Kroger Co.", quantity: "1 gal", imageUrl: null },
    });
    const [url, init] = fetchMock.mock.calls[1];
    expect(String(url)).toContain("api.nal.usda.gov/fdc/v1/foods/search");
    expect(String(url)).not.toContain("test-key");
    expect(init.headers["X-Api-Key"]).toBe("test-key");
  });

  it("falls back to USDA when Open Food Facts errors", async () => {
    fetchMock
      .mockResolvedValueOnce(json({}, 500))
      .mockResolvedValueOnce(json({ foods: [{ description: "COLA", gtinUpc: COKE }] }));
    const body = await (await call(COKE)).json();
    expect(body.product.source).toBe("usda");
  });

  it("reports found:false when neither source knows the code", async () => {
    fetchMock.mockResolvedValueOnce(json({ status: 0 })).mockResolvedValueOnce(json({ foods: [] }));
    const res = await call(COKE);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ found: false, code: COKE });
  });

  it("returns 503 when every source fails or times out", async () => {
    fetchMock.mockRejectedValueOnce(new DOMException("t", "TimeoutError")).mockResolvedValueOnce(json({}, 503));
    const res = await call(COKE);
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toContain("test-key");
  });

  it("skips USDA when no key is set", async () => {
    vi.stubEnv("USDA_FDC_API_KEY", "");
    fetchMock.mockResolvedValueOnce(json({ status: 0 }));
    const res = await call(COKE);
    expect(await res.json()).toEqual({ found: false, code: COKE });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rate limits per IP with Retry-After", async () => {
    fetchMock.mockImplementation(async () => json({ status: 0 }));
    for (let i = 0; i < 30; i++) expect((await call(COKE, "9.9.9.9")).status).toBe(200);
    const blocked = await call(COKE, "9.9.9.9");
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await call(COKE, "8.8.8.8")).status).toBe(200);
  });
});
