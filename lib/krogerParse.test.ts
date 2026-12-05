import { describe, expect, it } from "vitest";
import { bannerName, cleanTerm, mergeOffers, parseProducts, parseStores } from "./krogerParse";

const product = (upc: string, regular: number, promo = 0, extra: object = {}) => ({
  upc, description: `Item ${upc}`, brand: "Kroger",
  items: [{ price: { regular, promo }, size: "18 ct" }],
  images: [{ perspective: "front", sizes: [{ size: "medium", url: `https://www.kroger.com/product/images/medium/front/${upc}` }] }],
  ...extra,
});

describe("parseStores", () => {
  it("keeps the branch name, a tidy address and the banner shoppers know", () => {
    const [s] = parseStores([{ locationId: "66000002", chain: "FRYS", name: "Fry's Food And Drug - 30th St Thomas",
      address: { addressLine1: "3036 E THOMAS RD", city: "PHOENIX", state: "az", zipCode: "85016-1234" } }]);
    expect(s).toEqual({ id: "66000002", banner: "Fry's", name: "30th St Thomas", address: "3036 E Thomas Rd", city: "Phoenix", state: "AZ", zip: "85016" });
  });
  it("drops entries without a usable id", () => {
    expect(parseStores([{ locationId: "../x" }, {}])).toEqual([]);
  });
});

describe("parseProducts", () => {
  it("uses the promo price when it is lower, and keeps only Kroger image URLs", () => {
    const [a, b] = parseProducts([product("0001111060933", 3.39, 2.99), product("0001111060934", 4, 0, { images: [{ perspective: "front", sizes: [{ size: "medium", url: "https://evil.example/x.png" }] }] })]);
    expect(a).toMatchObject({ price: 2.99, regular: 3.39, isPromo: true, size: "18 ct" });
    expect(a.image).toContain("https://www.kroger.com/");
    expect(b.image).toBeNull();
  });
  it("skips items with no price, a bad UPC or a repeat", () => {
    expect(parseProducts([product("1", 3), product("0001111060933", 0), product("0001111060935", 2), product("0001111060935", 2)])).toHaveLength(1);
  });
});

describe("mergeOffers", () => {
  it("lines up the same product across stores, cheapest store first", () => {
    const [p] = mergeOffers([
      { storeId: "a", items: parseProducts([product("0001111060933", 3.39)]) },
      { storeId: "b", items: parseProducts([product("0001111060933", 2.65)]) },
    ]);
    expect(p.offers.map((o) => [o.storeId, o.price])).toEqual([["b", 2.65], ["a", 3.39]]);
  });
});

describe("helpers", () => {
  it("maps banner codes", () => {
    expect(bannerName("KINGSOOPERS")).toBe("King Soopers");
    expect(bannerName("NEWBANNER")).toBe("Newbanner");
  });
  it("accepts only plain grocery searches", () => {
    expect(cleanTerm("  Whole   Milk ")).toBe("whole milk");
    expect(cleanTerm("a")).toBeNull();
    expect(cleanTerm("<script>")).toBeNull();
  });
});

describe("parseSize", () => {
  it("reads shelf labels into base units", async () => {
    const { parseSize } = await import("./krogerParse");
    expect(parseSize("16 oz")).toEqual({ qty: 453.592, base: "g" });
    expect(parseSize("1/2 gal")).toEqual({ qty: 1892.705, base: "ml" });
    expect(parseSize("12.7 fl oz")).toEqual({ qty: 375.583, base: "ml" });
    expect(parseSize("3 ct / 0.25 oz")).toEqual({ qty: 3, base: "each" });
    expect(parseSize("1 dozen")).toEqual({ qty: 12, base: "each" });
  });
  it("gives up on labels it can't read", async () => {
    const { parseSize } = await import("./krogerParse");
    expect(parseSize("16 slices / 12 oz")).toBeNull();
    expect(parseSize(null)).toBeNull();
  });
});
