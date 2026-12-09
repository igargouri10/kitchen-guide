import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { matchIngredient } from "./ingredientMatch";

// Canonical names from content/ingredients.csv, plus a few recipe-only names the pantry also knows.
const csv = readFileSync(new URL("../content/ingredients.csv", import.meta.url), "utf8")
  .split("\n").filter((l) => l && !l.startsWith("#") && !l.startsWith("name,")).map((l) => l.split(",")[0]);
const names = [...csv, "large egg", "garlic", "spaghetti", "chickpea", "yellow onion"];

const m = (product: string, brand?: string) => matchIngredient(product, names, brand)?.name ?? null;

describe("matchIngredient", () => {
  it("maps store milk to milk, ignoring brand, fat % and noise", () => {
    expect(m("Kroger 2% Reduced Fat Milk")).toBe("whole milk");
    expect(m("2% Reduced Fat Milk", "Kroger")).toBe("whole milk");
    expect(m("Vitamin D Whole Milk, 1 gal")).toBe("whole milk");
  });
  it("does not call plant or flavoured milks 'milk'", () => {
    expect(m("Silk Unsweetened Almond Milk")).toBeNull();
    expect(m("Goya Coconut Milk 13.5 fl oz")).toBeNull();
    expect(m("Hershey's Chocolate Milk")).toBeNull();
  });
  it("finds the ingredient's own name inside the product name, longest first", () => {
    expect(m("Kroger Extra Virgin Olive Oil 17 fl oz")).toBe("extra virgin olive oil");
    expect(m("Pure Olive Oil")).toBe("olive oil");
    expect(m("Heinz Tomato Ketchup")).toBe("ketchup");
    expect(m("Hellmann's Real Mayonnaise")).toBe("mayonnaise");
    expect(m("King Arthur Unbleached All-Purpose Flour 5 lb")).toBe("all-purpose flour");
    expect(m("Barilla Ditalini Pasta")).toBe("ditalini pasta");
    expect(m("Barilla Spaghetti No. 5")).toBe("spaghetti");
    expect(m("Grey Poupon Dijon Mustard")).toBe("dijon mustard");
  });
  it("uses shop synonyms", () => {
    expect(m("Land O Lakes Salted Butter")).toBe("unsalted butter");
    expect(m("Grade A Large Eggs, 12 ct")).toBe("large egg");
    expect(m("Heavy Whipping Cream")).toBe("heavy cream");
    expect(m("Hunt's Crushed Tomatoes")).toBe("canned crushed tomato");
    expect(m("Domino Pure Cane Sugar")).toBeNull();
    expect(m("Domino Granulated Sugar")).toBe("granulated sugar");
    expect(m("Morton Kosher Salt")).toBe("kosher salt");
    expect(m("Goya Garbanzo Beans")).toBe("chickpea");
  });
  it("requires a one-word ingredient to be the product itself, not a flavour", () => {
    expect(m("Fresh Garlic")).toBe("garlic");
    expect(m("McCormick Garlic Powder")).toBeNull();
    expect(m("Chicken Tuna Salad Kit")).toBeNull();
  });
  it("ignores what follows 'in' or 'with'", () => {
    expect(m("Chickpeas in Water")).toBe("chickpea");
    expect(m("Sparkling Water with Lime")).toBeNull();
  });
  it("returns null when nothing fits", () => {
    expect(m("Doritos Nacho Cheese")).toBeNull();
    expect(m("")).toBeNull();
  });
  it("reports how it matched", () => {
    expect(matchIngredient("Hellmann's Mayonnaise", names)?.via).toBe("name");
    expect(matchIngredient("Milk", names)?.via).toBe("alias");
  });
});
