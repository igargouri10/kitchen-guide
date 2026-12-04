import { describe, expect, it } from "vitest";
import { ingredientVocabulary, rankRecipes, type PantryRecipe } from "./pantry";

const r = (slug: string, names: string[], extra: Partial<PantryRecipe> = {}): PantryRecipe => ({
  slug,
  title: slug,
  cuisine: "test",
  minutes: 10,
  diet_tags: [],
  ingredients: names.map((n) => ({ name: n.replace("?", ""), optional: n.endsWith("?") })),
  ...extra,
});

const pasta = r("pasta", ["spaghetti", "garlic", "olive oil", "kosher salt", "parsley?"]);
const omelet = r("omelet", ["large egg", "unsalted butter", "kosher salt"], { diet_tags: ["vegetarian"] });
const tacos = r("tacos", ["corn tortilla", "ground beef", "lime", "white onion", "fresh cilantro"]);

describe("rankRecipes", () => {
  it("ranks full coverage first and lists what is missing", () => {
    const out = rankRecipes([tacos, pasta, omelet], ["spaghetti", "garlic", "large egg"], {
      assumeBasics: true,
      diet: "any",
    });
    expect(out.map((x) => x.recipe.slug)).toEqual(["pasta", "omelet"]);
    expect(out[0].coverage).toBe(1);
    expect(out[0].missing).toEqual([]);
    expect(out[1].missing).toEqual(["unsalted butter"]);
    expect(out[1].score).toBeCloseTo(1 / 2 - 0.1);
    expect(out[0].have).toEqual(["spaghetti", "garlic"]);
  });

  it("does not count basics unless allowed", () => {
    const [p] = rankRecipes([pasta], ["spaghetti", "garlic"], { assumeBasics: false, diet: "any" });
    expect(p.missing).toEqual(["olive oil", "kosher salt"]);
    expect(p.coverage).toBe(0.5);
  });

  it("ignores optional ingredients", () => {
    const [p] = rankRecipes([pasta], ["spaghetti", "garlic"], { assumeBasics: true, diet: "any" });
    expect(p.missing).not.toContain("parsley");
  });

  it("needs at least one typed ingredient, not just basics", () => {
    expect(rankRecipes([pasta], [], { assumeBasics: true, diet: "any" })).toEqual([]);
  });

  it("filters by diet", () => {
    const out = rankRecipes([pasta, omelet], ["garlic", "large egg"], { assumeBasics: true, diet: "vegetarian" });
    expect(out.map((x) => x.recipe.slug)).toEqual(["omelet"]);
  });
});

describe("ingredientVocabulary", () => {
  it("lists each name once, most used first", () => {
    expect(ingredientVocabulary([pasta, omelet]).slice(0, 1)).toEqual(["kosher salt"]);
    expect(new Set(ingredientVocabulary([pasta, omelet, tacos])).size).toBe(ingredientVocabulary([pasta, omelet, tacos]).length);
  });
});
