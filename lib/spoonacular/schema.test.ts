import { describe, expect, it } from "vitest";
import { mapResults, normalizeQuery, recipePageUrl, searchParamsSchema } from "./schema";

describe("searchParamsSchema", () => {
  it("accepts a normal query and trims it", () => {
    expect(searchParamsSchema.parse({ q: "  lentil soup " })).toEqual({ q: "lentil soup" });
  });
  it("accepts an allow-listed cuisine", () => {
    expect(searchParamsSchema.parse({ q: "rice", cuisine: "Middle Eastern" }).cuisine).toBe("Middle Eastern");
  });
  it("rejects a cuisine outside the list", () => {
    expect(searchParamsSchema.safeParse({ q: "rice", cuisine: "Klingon" }).success).toBe(false);
  });
  it("rejects too short and too long queries", () => {
    expect(searchParamsSchema.safeParse({ q: "a" }).success).toBe(false);
    expect(searchParamsSchema.safeParse({ q: " " }).success).toBe(false);
    expect(searchParamsSchema.safeParse({ q: "x".repeat(61) }).success).toBe(false);
  });
  it("rejects characters that could smuggle parameters or markup", () => {
    for (const q of ["pasta&apiKey=1", "a<script>", "x;drop", "a=b", "a/b", "a?b"]) {
      expect(searchParamsSchema.safeParse({ q }).success, q).toBe(false);
    }
  });
  it("allows accented letters", () => {
    expect(searchParamsSchema.safeParse({ q: "crème brûlée" }).success).toBe(true);
  });
});

describe("normalizeQuery", () => {
  it("makes equal searches equal", () => {
    expect(normalizeQuery("  Lentil   SOUP ")).toBe("lentil soup");
  });
});

describe("mapResults", () => {
  it("keeps only id, title, image and a built link", () => {
    const out = mapResults({
      results: [{
        id: 657933, title: "Ratatouille Pasta", image: "https://img.spoonacular.com/recipes/657933-312x231.jpg", imageType: "jpg",
        extendedIngredients: [{ name: "salt" }], analyzedInstructions: [{ steps: [] }], summary: "long text", sourceUrl: "https://x.test",
      }],
    });
    expect(out).toEqual([{
      id: 657933, title: "Ratatouille Pasta",
      imageUrl: "https://img.spoonacular.com/recipes/657933-312x231.jpg",
      url: "https://spoonacular.com/recipes/ratatouille-pasta-657933",
    }]);
    expect(Object.keys(out[0]).sort()).toEqual(["id", "imageUrl", "title", "url"]);
  });
  it("drops images that are not on spoonacular's CDN", () => {
    expect(mapResults({ results: [{ id: 1, title: "A", image: "https://evil.test/a.jpg" }] })[0].imageUrl).toBeNull();
    expect(mapResults({ results: [{ id: 1, title: "A" }] })[0].imageUrl).toBeNull();
  });
  it("skips malformed rows and survives junk", () => {
    expect(mapResults({ results: [null, 5, { id: "7", title: "x" }, { id: -1, title: "x" }, { id: 2, title: "  " }, { id: 3, title: "ok" }] }).map((r) => r.id)).toEqual([3]);
    expect(mapResults(null)).toEqual([]);
    expect(mapResults({ results: "no" })).toEqual([]);
  });
  it("caps the result count and title length", () => {
    const rows = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, title: "t".repeat(500) }));
    const out = mapResults({ results: rows });
    expect(out).toHaveLength(12);
    expect(out[0].title).toHaveLength(200);
  });
});

describe("recipePageUrl", () => {
  it("builds a spoonacular page with the id last", () => {
    expect(recipePageUrl(42, "Crème Brûlée & Co.")).toBe("https://spoonacular.com/recipes/creme-brulee-co-42");
    expect(recipePageUrl(42, "***")).toBe("https://spoonacular.com/recipes/42");
  });
});
