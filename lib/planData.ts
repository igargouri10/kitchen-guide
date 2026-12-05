import grocery from "../content/grocery.json";
import { getRecipe, getRecipeSlugs, totalMinutes, type RecipeDetail } from "./recipes";
import { regionPrices } from "./prices";
import type { GroceryMap, PlanRecipe, PriceTable } from "./plan";
import type { BaseUnit } from "./units";

export const GROCERY = grocery as GroceryMap;

const OVEN = /\b(oven|bake|baking|roast|broil)/i;

function toPlanRecipe(d: RecipeDetail): PlanRecipe {
  return {
    slug: d.slug,
    title: d.title,
    cuisine: d.cuisine.name,
    servings: d.servings,
    minutes: totalMinutes(d),
    diet_tags: d.diet_tags,
    needsOven: d.steps.some((s) => OVEN.test(s.body)),
    ingredients: d.ingredients.map((i) => ({
      name: i.name, qty_base: Number(i.qty_base), base_unit: i.base_unit,
      density_g_per_ml: i.density_g_per_ml, optional: i.optional,
    })),
  };
}

/** Every recipe with the fields the planner needs. Null when the database is unreachable. */
export async function getPlanRecipes(): Promise<PlanRecipe[] | null> {
  const slugs = await getRecipeSlugs();
  if (slugs.length === 0) return null;
  const details = await Promise.all(slugs.map(getRecipe));
  return details.filter((d): d is RecipeDetail => d !== null).map(toPlanRecipe);
}

const BASES: ReadonlySet<string> = new Set(["g", "ml", "each"]);

/** Latest cheapest price, per state, for every product the grocery map uses. */
export async function getPriceTable(): Promise<PriceTable> {
  const ids = [...new Set(Object.values(GROCERY).map((e) => e.product_id).filter((x): x is string => !!x))];
  const rows = await Promise.all(ids.map((id) => regionPrices(id)));
  const table: PriceTable = {};
  ids.forEach((id, i) => {
    const byState: PriceTable[string] = {};
    for (const r of rows[i]) {
      if (!r.region) continue;
      byState[r.region] = {
        price: Number(r.cheapest_price),
        unitPrice: r.unit_price_per_base === null ? null : Number(r.unit_price_per_base),
        base: r.base_unit && BASES.has(r.base_unit) ? (r.base_unit as BaseUnit) : null,
        banner: r.banner,
        city: r.city,
      };
    }
    table[id] = byState;
  });
  return table;
}

/** States with prices, and the store banners seen there (for the "your stores" step). */
export function storesByState(table: PriceTable): Record<string, Array<{ banner: string; city: string | null }>> {
  const out: Record<string, Map<string, string | null>> = {};
  for (const byState of Object.values(table)) {
    for (const [st, r] of Object.entries(byState)) {
      if (!r.banner) continue;
      (out[st] ??= new Map()).set(r.banner, r.city);
    }
  }
  return Object.fromEntries(Object.entries(out).map(([st, m]) => [st, [...m].map(([banner, city]) => ({ banner, city }))]));
}
