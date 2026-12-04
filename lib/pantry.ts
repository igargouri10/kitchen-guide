/**
 * "Cook from what I have": ranks recipes by how much of each one the pantry already covers.
 * Score (design §4.3): coverage − 0.1 × missing_count. The expiring-soon bonus needs dates the
 * typed pantry doesn't have yet, so it is left out here. Optional ingredients never count.
 */

export interface PantryRecipe {
  slug: string;
  title: string;
  cuisine: string;
  minutes: number;
  diet_tags: string[];
  ingredients: Array<{ name: string; optional: boolean }>;
}

export type Diet = "any" | "vegetarian" | "vegan" | "gluten-free" | "dairy-free";

/** Things almost every kitchen has. Counted as "in the pantry" when the user allows it. */
export const BASICS: ReadonlySet<string> = new Set([
  "water", "warm water", "boiling water", "kosher salt", "black pepper", "vegetable oil", "olive oil",
]);

export interface RankedRecipe {
  recipe: PantryRecipe;
  /** Required ingredients the user has (assumed basics are left out of both lists). */
  have: string[];
  /** Required ingredients the user still needs. */
  missing: string[];
  /** Share of required ingredients covered, 0 to 1. */
  coverage: number;
  score: number;
}

export interface RankOptions {
  assumeBasics: boolean;
  diet: Diet;
}

export function rankRecipes(
  recipes: PantryRecipe[],
  pantry: Iterable<string>,
  { assumeBasics, diet }: RankOptions,
): RankedRecipe[] {
  const owned = new Set(pantry);
  const hasIt = (name: string) => owned.has(name) || (assumeBasics && BASICS.has(name));

  const ranked: RankedRecipe[] = [];
  for (const recipe of recipes) {
    if (diet !== "any" && !recipe.diet_tags.includes(diet)) continue;
    // Assumed basics are free: they don't count for or against a recipe.
    const required = [...new Set(recipe.ingredients.filter((i) => !i.optional).map((i) => i.name))]
      .filter((n) => !(assumeBasics && BASICS.has(n)));
    if (required.length === 0) continue;
    const have = required.filter(hasIt);
    // A recipe is only a suggestion if something the user actually typed is in it.
    if (!required.some((n) => owned.has(n))) continue;
    const missing = required.filter((n) => !hasIt(n));
    const coverage = have.length / required.length;
    ranked.push({ recipe, have, missing, coverage, score: coverage - 0.1 * missing.length });
  }
  return ranked.sort(
    (a, b) =>
      b.score - a.score ||
      a.missing.length - b.missing.length ||
      a.recipe.title.localeCompare(b.recipe.title),
  );
}

/** Every ingredient name used by the recipes, most used first, for the search box. */
export function ingredientVocabulary(recipes: PantryRecipe[]): string[] {
  const counts = new Map<string, number>();
  for (const r of recipes) for (const i of r.ingredients) counts.set(i.name, (counts.get(i.name) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n]) => n);
}
