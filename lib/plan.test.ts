import { describe, expect, it } from "vitest";
import {
  buildGroceryList, generatePlan, listTotal, mealCost, recipeMoods, reorderWeek, resolvePrice, sortGroceries, swapMeal, toProductUnit,
  zipToState, type GroceryItem, type GroceryMap, type PlanRecipe, type Prefs, type PriceTable,
} from "./plan";

const ing = (name: string, qty_base: number, base_unit: "g" | "ml" | "each", density: number | null = null) =>
  ({ name, qty_base, base_unit, density_g_per_ml: density, optional: false });

const recipe = (slug: string, over: Partial<PlanRecipe> = {}): PlanRecipe => ({
  slug, title: slug, cuisine: "Test", servings: 4, minutes: 40, diet_tags: [], needsOven: false,
  ingredients: [ing("yellow onion", 1, "each"), ing("garlic", 3, "each")], ...over,
});

const MAP: GroceryMap = {
  "yellow onion": { aisle: "produce", product_id: "onion", product: "Yellow Onions 3 lb", unit_g: 200 },
  garlic: { aisle: "produce", product_id: "garlic", product: "Garlic", unit_g: 5, item_g: 50 },
  spaghetti: { aisle: "grains", product_id: "spag", product: "Spaghetti" },
  "kosher salt": { aisle: "spices", product_id: "salt" },
  saffron: { aisle: "spices" },
  butter: { aisle: "dairy", product_id: "butter", pack_qty: 453.6, pack_unit: "g" },
};

const row = (price: number, unitPrice: number | null, base: "g" | "ml" | "each" | null) =>
  ({ price, unitPrice, base, banner: "Kroger", city: "Dallas" });

const TABLE: PriceTable = {
  onion: { TX: row(2.19, 2.19 / 1361, "g"), OH: row(2.49, 2.49 / 1361, "g") },
  garlic: { TX: row(0.5, 0.5, "each") },
  spag: { OH: row(1, 1 / 453.5, "g"), GA: row(1.2, 1.2 / 453.5, "g"), MI: row(1.5, 1.5 / 453.5, "g") },
  salt: { TX: row(3.49, 3.49 / 1360, "g") },
  butter: { TX: row(4.79, null, null) },
};

const PREFS: Prefs = {
  zip: "75201", state: "TX", people: 2, days: [0, 2, 4], budget: 60, moods: [], diet: "any", hasOven: true,
};

describe("zipToState", () => {
  it("maps ZIP prefixes to states", () => {
    expect(zipToState("75201")).toBe("TX");
    expect(zipToState("45202")).toBe("OH");
    expect(zipToState("97201")).toBe("OR");
    expect(zipToState("00501")).toBe("NY");
  });
  it("rejects anything that isn't five digits", () => {
    expect(zipToState("7520")).toBeNull();
    expect(zipToState("abcde")).toBeNull();
  });
});

describe("toProductUnit", () => {
  it("converts cloves to bulbs through grams", () => {
    expect(toProductUnit(10, "each", null, MAP.garlic, "each")).toBeCloseTo(1);
  });
  it("converts items to grams", () => {
    expect(toProductUnit(2, "each", null, MAP["yellow onion"], "g")).toBe(400);
  });
  it("converts millilitres to grams with the density", () => {
    expect(toProductUnit(100, "ml", 0.5, { aisle: "baking" }, "g")).toBe(50);
  });
  it("gives up when an item has no weight", () => {
    expect(toProductUnit(1, "each", null, { aisle: "produce" }, "g")).toBeNull();
  });
});

describe("resolvePrice", () => {
  it("uses the local state's price and pack size", () => {
    const p = resolvePrice(MAP["yellow onion"], "TX", TABLE)!;
    expect(p.price).toBe(2.19);
    expect(p.packQty).toBeCloseTo(1361);
    expect(p.isEstimate).toBe(false);
  });
  it("falls back to the median of other states, flagged as an estimate", () => {
    const p = resolvePrice(MAP.spaghetti, "TX", TABLE)!;
    expect(p.price).toBe(1.2);
    expect(p.isEstimate).toBe(true);
  });
  it("uses the map's pack size when the store data has none", () => {
    expect(resolvePrice(MAP.butter, "TX", TABLE)!.packQty).toBe(453.6);
  });
  it("is null for items with no product", () => {
    expect(resolvePrice(MAP.saffron, "TX", TABLE)).toBeNull();
  });
});

describe("withStorePrices", () => {
  const store = { id: "01600587", banner: "Kroger", name: "Short North" };
  it("uses the shopper's store over the state's cheapest, by UPC", async () => {
    const { withStorePrices } = await import("./plan");
    const map: GroceryMap = { ...MAP, "yellow onion": { ...MAP["yellow onion"], upc: "0001" }, saffron: { aisle: "spices", upc: "0002" } };
    const t = withStorePrices(TABLE, map, "TX", {
      "0001": { price: 3, sizeQty: 1361, sizeBase: "g" },
      "0002": { price: 21.99, sizeQty: null, sizeBase: null },
    }, store);
    const onion = resolvePrice(map["yellow onion"], "TX", t)!;
    expect(onion.price).toBe(3);
    expect(onion.banner).toBe("Kroger");
    expect(onion.isEstimate).toBe(false);
    // An item with no readable pack size and no fallback size can't be priced.
    expect(resolvePrice(map.saffron, "TX", t)).toBeNull();
    // Other states are untouched.
    expect(resolvePrice(map["yellow onion"], "OH", t)!.price).toBe(2.49);
  });
  it("converts brewed coffee to grounds with the entry's own ratio", () => {
    expect(toProductUnit(355, "ml", null, { aisle: "oils", g_per_ml: 0.04 }, "g")).toBeCloseTo(14.2);
  });
});

describe("buildGroceryList", () => {
  const meals = [
    { recipe: recipe("a"), scale: 1 },
    { recipe: recipe("b", { ingredients: [ing("yellow onion", 2, "each"), ing("kosher salt", 5, "g"), ing("saffron", 0.3, "ml")] }), scale: 1 },
  ];
  const list = buildGroceryList(meals, "TX", TABLE, MAP, new Set(["garlic"]));
  const by = Object.fromEntries(list.map((i) => [i.name, i]));

  it("adds up the same ingredient across meals and buys whole packs", () => {
    expect(by["yellow onion"].need.each).toBe(3);
    expect(by["yellow onion"].packs).toBe(1);
    expect(by["yellow onion"].cost).toBe(2.19);
    expect(by["yellow onion"].usedIn).toEqual(["a", "b"]);
  });
  it("marks staples, pantry items and untracked items, and leaves them out of the total", () => {
    expect(by["kosher salt"].status).toBe("staple");
    expect(by.garlic.status).toBe("have");
    expect(by.saffron.status).toBe("untracked");
    expect(listTotal(list)).toBe(2.19);
  });
});

describe("mealCost", () => {
  it("counts only the share of each pack a meal uses", () => {
    const m = mealCost({ recipe: recipe("a"), scale: 1 }, "TX", TABLE, MAP);
    // 200 g of a 1361 g bag + 3 cloves of a 10-clove bulb
    expect(m.cost).toBeCloseTo(2.19 * 200 / 1361 + 0.5 * 0.3, 2);
    expect(m.priced).toBe(2);
  });
});

describe("recipeMoods", () => {
  it("derives moods from time, tags, ingredients and title", () => {
    const r = recipe("x", { title: "Beef Chili", minutes: 25, diet_tags: ["vegetarian"], servings: 6,
      ingredients: [ing("jalapeno", 1, "each")] });
    expect(recipeMoods(r).sort()).toEqual(["comfort", "family", "meat-free", "quick", "spicy"]);
  });
});

describe("generatePlan", () => {
  const recipes = [
    recipe("a"), recipe("b"), recipe("c"), recipe("d", { needsOven: true }),
    recipe("e", { diet_tags: ["vegetarian"], minutes: 20 }), recipe("tiramisu"),
  ];
  const ctx = { recipes, table: TABLE, map: MAP };

  it("picks one distinct dinner per day and never a dessert", () => {
    const p = generatePlan(PREFS, ctx, 7);
    expect(p.slugs).toHaveLength(3);
    expect(new Set(p.slugs).size).toBe(3);
    expect(p.slugs).not.toContain("tiramisu");
  });
  it("respects diet and kitchen", () => {
    const p = generatePlan({ ...PREFS, diet: "vegetarian", days: [0, 1] }, ctx, 7);
    expect(p.slugs).toEqual(["e"]);
    const noOven = generatePlan({ ...PREFS, hasOven: false, days: [0, 1, 2, 3, 4] }, ctx, 7);
    expect(noOven.slugs).not.toContain("d");
  });
  it("is repeatable for a seed", () => {
    expect(generatePlan(PREFS, ctx, 42).slugs).toEqual(generatePlan(PREFS, ctx, 42).slugs);
  });
  it("swaps one day for a dinner not already in the week", () => {
    const week = ["a", "b", "c"];
    const next = swapMeal(PREFS, ctx, week, 1);
    expect(next[0]).toBe("a");
    expect(next[2]).toBe("c");
    expect(week).not.toContain(next[1]);
  });
});

describe("labels", () => {
  it("shows store packs the way shelves do", async () => {
    const { packLabel } = await import("./plan");
    expect(packLabel(1361, "g")).toBe("3 lb");
    expect(packLabel(227, "g")).toBe("227 g");
    expect(packLabel(1892.7, "ml")).toBe("1.9 L");
    expect(packLabel(12, "each")).toBe("12 count");
  });
  it("shows what's needed in kitchen units", async () => {
    const { needLabel } = await import("./plan");
    expect(needLabel({ ml: 44 })).toBe("3 tbsp");
    expect(needLabel({ ml: 5 })).toBe("1 tsp");
    expect(needLabel({ ml: 355 })).toBe("1½ cups");
    expect(needLabel({ each: 0.5 })).toBe("½");
    expect(needLabel({ g: 450, each: 2 })).toBe("450 g + 2");
  });
});

describe("sortGroceries", () => {
  const it_ = (name: string, cost?: number): GroceryItem => ({ name, aisle: "produce", status: cost ? "buy" : "untracked", need: {}, usedIn: [], cost });
  const items = [it_("onion", 2), it_("apple"), it_("garlic", 5), it_("basil", 2)];
  const names = (x: GroceryItem[]) => x.map((i) => i.name);
  it("sorts by name", () => expect(names(sortGroceries(items, "name"))).toEqual(["apple", "basil", "garlic", "onion"]));
  it("sorts by price, dearest first and untracked items last", () =>
    expect(names(sortGroceries(items, "price"))).toEqual(["garlic", "basil", "onion", "apple"]));
  it("puts ticked items last", () =>
    expect(names(sortGroceries(items, "left", ["apple", "garlic"]))).toEqual(["basil", "onion", "apple", "garlic"]));
  it("leaves the input alone", () => expect(names(items)).toEqual(["onion", "apple", "garlic", "basil"]));
});

describe("reorderWeek", () => {
  it("moves dinners with their swap counts and keeps the rest of the plan", () => {
    const plan = { slugs: ["a", "b", "c"], swaps: [1, 0, 2], seed: 9 };
    expect(reorderWeek(plan, [2, 0, 1])).toEqual({ slugs: ["c", "a", "b"], swaps: [2, 1, 0], seed: 9 });
  });
  it("keeps dinners it was not told about", () => {
    expect(reorderWeek({ slugs: ["a", "gone", "c"], swaps: [] }, [2, 0])).toEqual({ slugs: ["c", "a", "gone"], swaps: [0, 0, 0] });
  });
});
