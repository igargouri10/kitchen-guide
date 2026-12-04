import { describe, expect, it } from "vitest";
import { displayText, formatQty, fraction, type IngredientQty } from "./units";

const q = (p: Partial<IngredientQty>): IngredientQty => ({
  qty_base: 1, base_unit: "g", display_unit: "g", density_g_per_ml: null, is_liquid: false, ...p,
});
const show = (x: IngredientQty, s: "as-written" | "metric" | "us", scale = 1) =>
  displayText(formatQty(x, s, scale));

describe("fraction", () => {
  it.each([[0.5, "½"], [1.5, "1 ½"], [0.333, "⅓"], [2, "2"], [0.97, "1"], [0.01, "⅛"], [2.75, "2 ¾"]])(
    "%s -> %s", (x, out) => expect(fraction(x)).toBe(out));
});

describe("golden conversions", () => {
  const flourCup = q({ qty_base: 236.588, base_unit: "ml", display_unit: "cup", density_g_per_ml: 0.507 });
  it("1 cup flour: as written / metric weighs it / US", () => {
    expect(show(flourCup, "as-written")).toBe("1 cup");
    expect(show(flourCup, "metric")).toBe("120 g");
    expect(show(flourCup, "us")).toBe("1 cup");
  });
  it("1 cup milk stays volume in metric", () => {
    const milk = q({ qty_base: 236.588, base_unit: "ml", display_unit: "cup", density_g_per_ml: 1.03, is_liquid: true });
    expect(show(milk, "metric")).toBe("240 ml");
  });
  it("small volumes stay in spoons", () => {
    const tsp = q({ qty_base: 4.92892, base_unit: "ml", display_unit: "tsp", density_g_per_ml: 1.2 });
    expect(show(tsp, "metric")).toBe("1 tsp");
    expect(show(tsp, "us")).toBe("1 tsp");
    const tbsp2 = q({ qty_base: 29.5736, base_unit: "ml", display_unit: "tbsp", is_liquid: true });
    expect(show(tbsp2, "metric")).toBe("2 tbsp");
    expect(show(tbsp2, "us")).toBe("2 tbsp");
  });
  it("450 g pasta -> US 1 lb", () => {
    const pasta = q({ qty_base: 450 });
    expect(show(pasta, "metric")).toBe("450 g");
    expect(show(pasta, "us")).toBe("1 lb");
  });
  it("1 lb beef -> metric 455 g; 2.2 lb -> 1 kg", () => {
    const beef = q({ qty_base: 453.592, display_unit: "lb" });
    expect(show(beef, "as-written")).toBe("1 lb");
    expect(show(beef, "metric")).toBe("455 g");
    expect(show(q({ qty_base: 997.9 }), "metric")).toBe("1 kg");
  });
  it("ounces under a pound", () => {
    expect(show(q({ qty_base: 226.8 }), "us")).toBe("8 oz");
    expect(show(q({ qty_base: 56.7 }), "us")).toBe("2 oz");
  });
  it("2 L stock", () => {
    const stock = q({ qty_base: 2000, base_unit: "ml", display_unit: "l", is_liquid: true });
    expect(show(stock, "metric")).toBe("2 l");
    expect(show(stock, "us")).toBe("8 ½ cup");
  });
  it("counts, cloves and cans scale and pluralize", () => {
    const garlic = q({ qty_base: 3, base_unit: "each", display_unit: "clove" });
    expect(show(garlic, "us")).toBe("3 cloves");
    expect(show(garlic, "metric", 0.5)).toBe("1 ½ cloves");
    expect(show(q({ qty_base: 1, base_unit: "each", display_unit: "can" }), "metric")).toBe("1 can");
    expect(show(q({ qty_base: 2, base_unit: "each", display_unit: "each" }), "us")).toBe("2");
    expect(show(q({ qty_base: 2, base_unit: "each", display_unit: "each" }), "us", 13 / 12)).toBe("2");
    expect(show(q({ qty_base: 1, base_unit: "each", display_unit: "each" }), "us", 0.25)).toBe("½");
  });
  it("scaling doubles", () => {
    expect(show(flourCup, "us", 2)).toBe("2 cup");
    expect(show(flourCup, "metric", 2)).toBe("240 g");
  });
  it("a pinch stays a pinch", () => {
    expect(show(q({ qty_base: 0.308, base_unit: "ml", display_unit: "pinch" }), "metric")).toBe("1 pinch");
  });
});
