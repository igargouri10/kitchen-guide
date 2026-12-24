/**
 * Weekly dinner planner: picks recipes that fit the household's diet, kitchen, mood and budget,
 * then prices one grocery list for the whole week from real Kroger-family shelf prices.
 *
 * Everything here is pure (no I/O) so it runs in the browser and in tests.
 * Prices come in as a table: product id → state → latest cheapest shelf price.
 */
import { BASICS, type Diet } from "./pantry";
import type { BaseUnit } from "./units";

// ------------------------------------------------------------------ types

export type Mood = "quick" | "meat-free" | "spicy" | "comfort" | "family" | "budget";

export const MOODS: Array<{ value: Mood; label: string; hint: string }> = [
  { value: "quick", label: "Speedy meals", hint: "Ready in 30 minutes or less" },
  { value: "budget", label: "Budget friendly", hint: "The cheapest dinners per serving" },
  { value: "comfort", label: "Comfort food", hint: "Stews, soups, curries and bakes" },
  { value: "spicy", label: "Bring the heat", hint: "Chili, harissa, jalapeño" },
  { value: "meat-free", label: "Meat-free nights", hint: "Vegetarian dinners" },
  { value: "family", label: "Big batch", hint: "Serves 6 or more as written" },
];

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export interface Prefs {
  zip: string;
  state: string;
  people: number;
  /** 0 = Monday … 6 = Sunday, ascending. */
  days: number[];
  /** Weekly grocery budget in dollars. */
  budget: number;
  moods: Mood[];
  diet: Diet;
  hasOven: boolean;
  /** The Kroger-family store the list is priced at, when one was picked near the ZIP. */
  store?: PlanStore;
}

export interface PlanStore { id: string; banner: string; name: string }

export interface PlanIngredient {
  name: string;
  qty_base: number;
  base_unit: BaseUnit;
  density_g_per_ml: number | null;
  optional: boolean;
}

export interface PlanRecipe {
  slug: string;
  title: string;
  cuisine: string;
  servings: number;
  minutes: number;
  diet_tags: string[];
  needsOven: boolean;
  ingredients: PlanIngredient[];
}

export interface PriceRow {
  price: number;
  /** Price per gram, millilitre or item; null when the pack size is unknown. */
  unitPrice: number | null;
  base: BaseUnit | null;
  banner: string | null;
  city: string | null;
}

/** product id → state → price row. */
export type PriceTable = Record<string, Record<string, PriceRow>>;

export interface GroceryEntry {
  aisle: Aisle;
  product_id?: string;
  /** Kroger UPC, used to look up today's price at the shopper's own store. */
  upc?: string;
  product?: string;
  /** Grams in one recipe "each" (a clove, a can, an onion). */
  unit_g?: number;
  /** Grams in one store "each" (a bulb of garlic, a bunch of cilantro). */
  item_g?: number;
  /** Pack size when the store data has none. */
  pack_qty?: number;
  pack_unit?: BaseUnit;
  /** Grams of product per millilitre the recipe asks for, when not the ingredient's density (brewed coffee → grounds). */
  g_per_ml?: number;
}

export type GroceryMap = Record<string, GroceryEntry>;

export type Aisle = "produce" | "meat" | "dairy" | "bakery" | "grains" | "cans" | "spices" | "oils" | "frozen" | "baking";

export const AISLES: Array<{ value: Aisle; label: string }> = [
  { value: "produce", label: "Fruit & veg" },
  { value: "meat", label: "Meat & fish" },
  { value: "dairy", label: "Dairy & eggs" },
  { value: "bakery", label: "Bread & tortillas" },
  { value: "grains", label: "Pasta, rice & grains" },
  { value: "cans", label: "Tins, jars & broth" },
  { value: "frozen", label: "Frozen" },
  { value: "baking", label: "Baking" },
  { value: "oils", label: "Oils, vinegars & sauces" },
  { value: "spices", label: "Herbs & spices" },
];

// ------------------------------------------------------------------ recipes

/** Sides, breads, desserts and breakfasts: not offered as a week-night dinner. */
export const NOT_DINNER: ReadonlySet<string> = new Set([
  "buttermilk-pancakes", "chocolate-chip-cookies", "classic-coleslaw", "skillet-cornbread", "chapati",
  "jeera-rice", "rice-kheer", "caprese-salad", "tiramisu", "arroz-con-leche", "guacamole",
  "mexican-red-rice", "pico-de-gallo", "bambalouni", "slata-mechouia",
]);

const SPICY = /chili|harissa|jalapeno|chipotle|red pepper flakes|green chili|dried red chili/;
const COMFORT = /chili|mac and cheese|lasagna|meatloaf|chowder|soup|stew|curry|masala|biryani|risotto|dal|chorba|lablabi|cacciatore|parmigiana|roast|enchilada|ojja|makrouna/i;

export function recipeMoods(r: PlanRecipe): Mood[] {
  const out: Mood[] = [];
  if (r.minutes <= 30) out.push("quick");
  if (r.diet_tags.includes("vegetarian")) out.push("meat-free");
  if (r.ingredients.some((i) => SPICY.test(i.name))) out.push("spicy");
  if (COMFORT.test(r.title)) out.push("comfort");
  if (r.servings >= 6) out.push("family");
  return out;
}

export function fitsDiet(r: PlanRecipe, diet: Diet): boolean {
  return diet === "any" || r.diet_tags.includes(diet);
}

export function eligible(recipes: PlanRecipe[], prefs: Pick<Prefs, "diet" | "hasOven">): PlanRecipe[] {
  return recipes.filter((r) => !NOT_DINNER.has(r.slug) && fitsDiet(r, prefs.diet) && (prefs.hasOven || !r.needsOven));
}

// ------------------------------------------------------------------ ZIP → state

// First three digits of a ZIP code → state (USPS prefix ranges).
const ZIP3: Array<[number, number, string]> = [
  [5, 5, "NY"], [6, 9, "PR"], [10, 27, "MA"], [28, 29, "RI"], [30, 38, "NH"], [39, 49, "ME"], [50, 59, "VT"],
  [60, 69, "CT"], [70, 89, "NJ"], [100, 149, "NY"], [150, 196, "PA"], [197, 199, "DE"], [200, 205, "DC"],
  [206, 219, "MD"], [220, 246, "VA"], [247, 268, "WV"], [270, 289, "NC"], [290, 299, "SC"], [300, 319, "GA"],
  [320, 349, "FL"], [350, 369, "AL"], [370, 385, "TN"], [386, 397, "MS"], [398, 399, "GA"], [400, 427, "KY"],
  [430, 459, "OH"], [460, 479, "IN"], [480, 499, "MI"], [500, 528, "IA"], [530, 549, "WI"], [550, 567, "MN"],
  [569, 569, "DC"], [570, 577, "SD"], [580, 588, "ND"], [590, 599, "MT"], [600, 629, "IL"], [630, 658, "MO"],
  [660, 679, "KS"], [680, 693, "NE"], [700, 715, "LA"], [716, 729, "AR"], [730, 749, "OK"], [750, 799, "TX"],
  [800, 816, "CO"], [820, 831, "WY"], [832, 838, "ID"], [840, 847, "UT"], [850, 865, "AZ"], [870, 884, "NM"],
  [885, 885, "TX"], [889, 898, "NV"], [900, 961, "CA"], [967, 968, "HI"], [970, 979, "OR"], [980, 994, "WA"],
  [995, 999, "AK"],
];

/** Two-letter state for a 5-digit ZIP code, or null if it is not a valid ZIP. */
export function zipToState(zip: string): string | null {
  if (!/^\d{5}$/.test(zip)) return null;
  const p = Number(zip.slice(0, 3));
  const hit = ZIP3.find(([lo, hi]) => p >= lo && p <= hi);
  return hit ? hit[2] : null;
}

// ------------------------------------------------------------------ pricing

function toGrams(qty: number, base: BaseUnit, density: number | null, e: GroceryEntry): number | null {
  if (base === "g") return qty;
  if (base === "ml") return qty * (e.g_per_ml ?? density ?? 1);
  return e.unit_g ? qty * e.unit_g : null;
}

/** Quantity in the store product's unit, or null when the units cannot be converted. */
export function toProductUnit(
  qty: number, base: BaseUnit, density: number | null, e: GroceryEntry, productBase: BaseUnit,
): number | null {
  // Same unit and no size difference between a recipe "each" and a store "each".
  if (base === productBase && (base !== "each" || !e.unit_g || !e.item_g || e.unit_g === e.item_g)) return qty;
  if (base === "ml" && productBase === "ml" && !e.g_per_ml) return qty;
  const g = toGrams(qty, base, density, e);
  if (g === null) return null;
  if (productBase === "g") return g;
  if (productBase === "ml") return g / (density ?? 1);
  return e.item_g ? g / e.item_g : null;
}

export interface ResolvedPrice extends PriceRow {
  /** Pack size in `base` units. */
  packQty: number;
  base: BaseUnit;
  /** True when the item isn't tracked in the chosen state and the national median is used. */
  isEstimate: boolean;
}

/** The price-table key for an entry: its tracked product, else its UPC. */
export function priceKey(e: GroceryEntry): string | null {
  return e.product_id ?? (e.upc ? `upc:${e.upc}` : null);
}

/** Today's shelf price for one UPC at one store. */
export interface ShelfPrice {
  price: number;
  /** Pack size in base units, parsed from the shelf label; null when unreadable. */
  sizeQty: number | null;
  sizeBase: BaseUnit | null;
}

/**
 * The state table with the shopper's own store laid over it: every item the store prices
 * today replaces the state's cheapest price for that item.
 */
export function withStorePrices(
  table: PriceTable, map: GroceryMap, state: string, shelf: Record<string, ShelfPrice>, store: PlanStore,
): PriceTable {
  const out: PriceTable = { ...table };
  for (const e of Object.values(map)) {
    const key = priceKey(e);
    const s = e.upc ? shelf[e.upc] : undefined;
    if (!key || !s) continue;
    const unit = s.sizeQty && s.sizeBase ? s.price / s.sizeQty : null;
    out[key] = { ...out[key], [state]: { price: s.price, unitPrice: unit, base: unit ? s.sizeBase : null, banner: store.banner, city: store.name } };
  }
  return out;
}

/** The pack price for an ingredient in a state; falls back to the median of other states. */
export function resolvePrice(e: GroceryEntry, state: string, table: PriceTable): ResolvedPrice | null {
  const key = priceKey(e);
  if (!key) return null;
  const rows = table[key];
  if (!rows) return null;
  const pack = (r: PriceRow): { packQty: number; base: BaseUnit } | null => {
    if (r.unitPrice && r.base) return { packQty: r.price / r.unitPrice, base: r.base };
    if (e.pack_qty && e.pack_unit) return { packQty: e.pack_qty, base: e.pack_unit };
    return null;
  };
  const local = rows[state];
  if (local) {
    const p = pack(local);
    return p ? { ...local, ...p, isEstimate: false } : null;
  }
  const all = Object.values(rows).sort((a, b) => a.price - b.price);
  if (all.length === 0) return null;
  const mid = all[Math.floor((all.length - 1) / 2)];
  const p = pack(mid);
  return p ? { ...mid, ...p, banner: null, city: null, isEstimate: true } : null;
}

// ------------------------------------------------------------------ grocery list

export type ItemStatus = "buy" | "untracked" | "staple" | "have";

export interface GroceryItem {
  name: string;
  aisle: Aisle;
  status: ItemStatus;
  /** Total needed, by recipe unit (a list can mix grams and items). */
  need: Partial<Record<BaseUnit, number>>;
  product?: string;
  packs?: number;
  packQty?: number;
  packBase?: BaseUnit;
  packPrice?: number;
  cost?: number;
  isEstimate?: boolean;
  /** Recipe titles that use this item. */
  usedIn: string[];
}

export interface PlannedMeal {
  recipe: PlanRecipe;
  /** Multiplier from the recipe's servings to the household size. */
  scale: number;
}

export function scaleFor(r: PlanRecipe, people: number): number {
  return people / r.servings;
}

export function buildGroceryList(
  meals: PlannedMeal[], state: string, table: PriceTable, map: GroceryMap, have: ReadonlySet<string> = new Set(),
): GroceryItem[] {
  const acc = new Map<string, { need: Partial<Record<BaseUnit, number>>; parts: PlanIngredient[]; scales: number[]; usedIn: Set<string> }>();
  for (const { recipe, scale } of meals) {
    for (const ing of recipe.ingredients) {
      if (ing.optional || !map[ing.name]) continue;
      const a = acc.get(ing.name) ?? { need: {}, parts: [], scales: [], usedIn: new Set<string>() };
      a.need[ing.base_unit] = (a.need[ing.base_unit] ?? 0) + ing.qty_base * scale;
      a.parts.push(ing);
      a.scales.push(scale);
      a.usedIn.add(recipe.title);
      acc.set(ing.name, a);
    }
  }
  const items: GroceryItem[] = [];
  for (const [name, a] of acc) {
    const e = map[name];
    const base: GroceryItem = { name, aisle: e.aisle, status: "buy", need: a.need, usedIn: [...a.usedIn] };
    if (BASICS.has(name)) { items.push({ ...base, status: "staple" }); continue; }
    if (have.has(name)) { items.push({ ...base, status: "have" }); continue; }
    const price = resolvePrice(e, state, table);
    if (!price) { items.push({ ...base, status: "untracked" }); continue; }
    let total = 0;
    let ok = true;
    a.parts.forEach((ing, i) => {
      const q = toProductUnit(ing.qty_base * a.scales[i], ing.base_unit, ing.density_g_per_ml, e, price.base);
      if (q === null) ok = false; else total += q;
    });
    if (!ok) { items.push({ ...base, status: "untracked" }); continue; }
    // A sliver over a whole pack (rounding in recipe amounts) shouldn't buy a second pack.
    const packs = Math.max(1, Math.ceil(total / price.packQty - 0.05));
    items.push({
      ...base, product: e.product, packs, packQty: price.packQty, packBase: price.base,
      packPrice: price.price, cost: round2(packs * price.price), isEstimate: price.isEstimate,
    });
  }
  const order = AISLES.map((x) => x.value);
  return items.sort((x, y) => order.indexOf(x.aisle) - order.indexOf(y.aisle) || x.name.localeCompare(y.name));
}

export function listTotal(items: GroceryItem[]): number {
  return round2(items.reduce((s, i) => s + (i.status === "buy" ? i.cost ?? 0 : 0), 0));
}

export type GrocerySort = "name" | "price" | "left";

export const GROCERY_SORTS: Array<{ value: GrocerySort; label: string }> = [
  { value: "name", label: "A to Z" },
  { value: "price", label: "Price" },
  { value: "left", label: "Still to buy" },
];

/** One aisle's items in the shopper's order. Ties, and items without a price, stay A to Z at the end. */
export function sortGroceries(items: GroceryItem[], sort: GrocerySort, checked: readonly string[] = []): GroceryItem[] {
  const byName = (a: GroceryItem, b: GroceryItem) => a.name.localeCompare(b.name);
  const done = new Set(checked);
  return [...items].sort((a, b) =>
    sort === "price" ? (b.cost ?? -1) - (a.cost ?? -1) || byName(a, b)
      : sort === "left" ? Number(done.has(a.name)) - Number(done.has(b.name)) || byName(a, b)
        : byName(a, b));
}

/**
 * The week with its dinners in another order. `order` lists places in the old week; the nights
 * stay as they are, and each dinner keeps its count of swaps.
 */
export function reorderWeek<P extends { slugs: string[]; swaps: number[] }>(plan: P, order: readonly number[]): P {
  const rest = plan.slugs.map((_, i) => i).filter((i) => !order.includes(i));
  const all = [...order, ...rest];
  return { ...plan, slugs: all.map((i) => plan.slugs[i]), swaps: all.map((i) => plan.swaps[i] ?? 0) };
}

/**
 * What one meal's ingredients cost, counting only the share of each pack it uses
 * (the week's list buys whole packs, which other meals may share). Returns the cost and
 * how many ingredients could be priced.
 */
export function mealCost(
  meal: PlannedMeal, state: string, table: PriceTable, map: GroceryMap,
): { cost: number; priced: number; total: number } {
  let cost = 0;
  let priced = 0;
  let total = 0;
  for (const ing of meal.recipe.ingredients) {
    const e = map[ing.name];
    if (ing.optional || !e || BASICS.has(ing.name)) continue;
    total++;
    const p = resolvePrice(e, state, table);
    if (!p) continue;
    const q = toProductUnit(ing.qty_base * meal.scale, ing.base_unit, ing.density_g_per_ml, e, p.base);
    if (q === null) continue;
    cost += (q / p.packQty) * p.price;
    priced++;
  }
  return { cost: round2(cost), priced, total };
}

// ------------------------------------------------------------------ planning

/** Small deterministic PRNG so "rebuild" gives a new plan and tests stay stable. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export interface PlanContext {
  recipes: PlanRecipe[];
  table: PriceTable;
  map: GroceryMap;
  have?: ReadonlySet<string>;
}

interface Scored { slugs: string[]; cost: number; score: number }

/** Dollars assumed for an item we can't price yet, when comparing candidate weeks. */
const UNTRACKED_GUESS = 3;

function scoreWeek(slugs: string[], prefs: Prefs, ctx: PlanContext, bySlug: Map<string, PlanRecipe>, cheap: ReadonlySet<string>): Scored {
  const meals = slugs.map((s) => { const r = bySlug.get(s)!; return { recipe: r, scale: scaleFor(r, prefs.people) }; });
  const list = buildGroceryList(meals, prefs.state, ctx.table, ctx.map, ctx.have);
  const cost = listTotal(list);
  // Untracked items still cost money: count a typical item price so they don't look free.
  const judged = cost + list.filter((i) => i.status === "untracked").length * UNTRACKED_GUESS;
  let score = 0;
  for (const m of meals) {
    const moods = recipeMoods(m.recipe);
    if (cheap.has(m.recipe.slug)) moods.push("budget");
    score += prefs.moods.filter((x) => moods.includes(x)).length * 2;
  }
  score += new Set(meals.map((m) => m.recipe.cuisine)).size * 0.75;
  if (cost > prefs.budget) score -= 10 + (cost - prefs.budget);
  score -= (judged / Math.max(prefs.budget, 1)) * 2;
  return { slugs, cost, score };
}

/** The cheaper half of the eligible dinners, by what one serving costs. */
function cheapSet(pool: PlanRecipe[], prefs: Prefs, ctx: PlanContext): Set<string> {
  const per = pool.map((r) => ({ slug: r.slug, c: mealCost({ recipe: r, scale: 1 / r.servings }, prefs.state, ctx.table, ctx.map).cost }));
  per.sort((a, b) => a.c - b.c);
  return new Set(per.slice(0, Math.ceil(per.length / 2)).map((p) => p.slug));
}

/**
 * One dinner per chosen day. Samples many candidate weeks (weighted towards the chosen moods)
 * and keeps the one that best fits moods and variety without going over budget.
 */
export function generatePlan(prefs: Prefs, ctx: PlanContext, seed: number, tries = 250): Scored {
  const pool = eligible(ctx.recipes, prefs);
  const k = Math.min(prefs.days.length, pool.length);
  if (k === 0) return { slugs: [], cost: 0, score: 0 };
  const bySlug = new Map(pool.map((r) => [r.slug, r]));
  const cheap = cheapSet(pool, prefs, ctx);
  const weight = (r: PlanRecipe) => {
    const moods = recipeMoods(r);
    if (cheap.has(r.slug)) moods.push("budget");
    return 1 + 2 * prefs.moods.filter((m) => moods.includes(m)).length;
  };
  const rand = rng(seed);
  let best: Scored | null = null;
  for (let t = 0; t < tries; t++) {
    const left = [...pool];
    const pick: string[] = [];
    while (pick.length < k) {
      const total = left.reduce((s, r) => s + weight(r), 0);
      let x = rand() * total;
      let i = 0;
      while (i < left.length - 1 && (x -= weight(left[i])) > 0) i++;
      pick.push(left[i].slug);
      left.splice(i, 1);
    }
    const s = scoreWeek(pick, prefs, ctx, bySlug, cheap);
    if (!best || s.score > best.score) best = s;
  }
  return best!;
}

/** Replace one day's dinner with the best alternative not already in the week. */
export function swapMeal(prefs: Prefs, ctx: PlanContext, slugs: string[], day: number, nth = 0): string[] {
  const pool = eligible(ctx.recipes, prefs);
  const bySlug = new Map(pool.map((r) => [r.slug, r]));
  const cheap = cheapSet(pool, prefs, ctx);
  const options = pool
    .filter((r) => !slugs.includes(r.slug))
    .map((r) => {
      const next = [...slugs];
      next[day] = r.slug;
      return scoreWeek(next, prefs, ctx, bySlug, cheap);
    })
    .sort((a, b) => b.score - a.score);
  if (options.length === 0) return slugs;
  // Cycle through the top few so pressing "swap" again shows something new.
  return options[nth % Math.min(5, options.length)].slugs;
}

// ------------------------------------------------------------------ display

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function money(n: number): string {
  return `$${n.toFixed(2)}`;
}

const LB = 453.592;

/** A store pack: "3 lb", "1.9 L", "12 count", "227 g". */
export function packLabel(qty: number, base: BaseUnit): string {
  if (base === "each") return `${Math.round(qty)} count`;
  if (base === "g") {
    const lb = qty / LB;
    if (Math.abs(lb - Math.round(lb)) < 0.02 && Math.round(lb) >= 1) return `${Math.round(lb)} lb`;
  }
  if (qty >= 1000) return `${(qty / 1000).toFixed(1).replace(/\.0$/, "")} ${base === "g" ? "kg" : "L"}`;
  return `${Math.round(qty)} ${base}`;
}

const FRACTIONS: Record<number, string> = { 0.25: "¼", 0.5: "½", 0.75: "¾" };

function nice(n: number, step: number): string {
  const r = Math.max(step, Math.round(n / step) * step);
  const whole = Math.floor(r);
  const frac = FRACTIONS[Math.round((r - whole) * 100) / 100];
  return frac ? `${whole || ""}${frac}` : `${Math.round(r * 100) / 100}`;
}

/** What the week needs, in kitchen terms: "450 g", "1½ cups + 2", "3 tbsp". */
export function needLabel(need: Partial<Record<BaseUnit, number>>): string {
  const parts: string[] = [];
  if (need.g) parts.push(need.g >= 1000 ? `${(need.g / 1000).toFixed(1).replace(/\.0$/, "")} kg` : `${Math.round(need.g)} g`);
  if (need.ml) {
    const ml = need.ml;
    if (ml < 14) parts.push(`${nice(ml / 4.92892, 0.25)} tsp`);
    else if (ml < 59) parts.push(`${nice(ml / 14.7868, 0.5)} tbsp`);
    else if (ml < 1900) { const c = nice(ml / 236.588, 0.25); parts.push(`${c} ${c === "1" || c === "¼" || c === "½" || c === "¾" ? "cup" : "cups"}`); }
    else parts.push(`${(ml / 1000).toFixed(1).replace(/\.0$/, "")} L`);
  }
  if (need.each) parts.push(nice(need.each, 0.5));
  return parts.join(" + ");
}
