// Unit display (design 4.2). Quantities are stored in base units (g, ml, each) and converted
// only for display. Pure functions: covered by golden tests in lib/units.test.ts.

export type BaseUnit = "g" | "ml" | "each";
export type UnitSystem = "as-written" | "metric" | "us";

export interface IngredientQty {
  qty_base: number;
  base_unit: BaseUnit;
  display_unit: string; // unit the recipe was written in
  density_g_per_ml: number | null;
  is_liquid: boolean;
}

export interface Display {
  amount: string; // "1 ½", "250", "1.5"
  unit: string; // "cup", "g", "" for bare counts
}

const ML = { tsp: 4.92892, tbsp: 14.7868, cup: 236.588, "fl oz": 29.5735, l: 1000, pinch: 0.308 };
const G = { oz: 28.3495, lb: 453.592, kg: 1000 };

const FRACTIONS: Array<[number, string]> = [
  [0, ""], [1 / 8, "⅛"], [1 / 4, "¼"], [1 / 3, "⅓"], [3 / 8, "⅜"], [1 / 2, "½"],
  [5 / 8, "⅝"], [2 / 3, "⅔"], [3 / 4, "¾"], [7 / 8, "⅞"], [1, ""],
];

/** 1.5 -> "1 ½", 0.33 -> "⅓", 2 -> "2". Rounds to the nearest common kitchen fraction. */
export function fraction(x: number): string {
  if (x <= 0) return "0";
  let whole = Math.floor(x);
  const rest = x - whole;
  let best = FRACTIONS[0];
  for (const f of FRACTIONS) if (Math.abs(f[0] - rest) < Math.abs(best[0] - rest)) best = f;
  if (best[0] === 1) { whole += 1; best = FRACTIONS[0]; }
  if (whole === 0 && best[1] === "") return "⅛"; // never show 0 for a real amount
  return [whole || "", best[1]].filter(Boolean).join(" ");
}

/** Metric numbers: whole above 10, one decimal below; trims "1.0". */
function metricNumber(x: number, step = 1): string {
  if (x >= 10) return String(Math.round(x / step) * step);
  const r = Math.round(x * 10) / 10;
  return r === 0 ? "0.1" : String(r);
}

function plural(unit: string, amount: number): string {
  if (["clove", "can"].includes(unit) && amount > 1) return `${unit}s`;
  return unit;
}

function usVolume(ml: number): Display {
  if (ml < ML.tbsp * 0.99) return { amount: fraction(ml / ML.tsp), unit: "tsp" };
  if (ml < ML.cup / 4 * 0.99) return { amount: fraction(ml / ML.tbsp), unit: "tbsp" };
  return { amount: fraction(ml / ML.cup), unit: "cup" };
}

function usMass(g: number): Display {
  if (g < G.lb * 0.99) {
    const oz = g / G.oz;
    return { amount: oz < 4 ? fraction(oz) : String(Math.round(oz * 2) / 2), unit: "oz" };
  }
  return { amount: fraction(g / G.lb), unit: "lb" };
}

function metricMass(g: number): Display {
  if (g >= 997.5) return { amount: String(Math.round(g / 100) / 10), unit: "kg" }; // 1000 g after rounding
  return { amount: metricNumber(g, g >= 100 ? 5 : 1), unit: "g" };
}

function metricVolume(ml: number, isLiquid: boolean, density: number | null): Display {
  // small amounts stay in spoons in every system (metric spoons are standard)
  if (ml < ML.tbsp * 0.99) return { amount: fraction(ml / ML.tsp), unit: "tsp" };
  if (ml < ML.tbsp * 4 * 0.99) return { amount: fraction(ml / ML.tbsp), unit: "tbsp" };
  // dry goods measured by cup are weighed in metric kitchens
  if (!isLiquid && density) return metricMass(ml * density);
  if (ml >= 1000) return { amount: String(Math.round(ml / 100) / 10), unit: "l" };
  return { amount: metricNumber(ml, ml >= 100 ? 10 : 5), unit: "ml" };
}

function asWritten(q: IngredientQty, base: number): Display {
  const u = q.display_unit;
  if (q.base_unit === "each") {
    // eggs, cloves, cans: nearest half, never below ½
    const n = Math.max(0.5, Math.round(base * 2) / 2);
    return { amount: fraction(n), unit: u === "each" ? "" : plural(u, n) };
  }
  if (u in ML) return { amount: u === "l" ? metricNumber(base / ML.l) : fraction(base / ML[u as keyof typeof ML]), unit: u };
  if (u in G) return { amount: u === "kg" ? metricNumber(base / G.kg) : fraction(base / G[u as keyof typeof G]), unit: u };
  return { amount: metricNumber(base, base >= 100 ? 5 : 1), unit: u }; // g or ml as written
}

/** Format one ingredient quantity for display. `scale` = desired servings / recipe servings. */
export function formatQty(q: IngredientQty, system: UnitSystem, scale = 1): Display {
  const base = q.qty_base * scale;
  if (q.display_unit === "pinch" && scale <= 1.5) return { amount: fraction(base / ML.pinch), unit: "pinch" };
  if (system === "as-written" || q.base_unit === "each") return asWritten(q, base);
  if (system === "us") return q.base_unit === "g" ? usMass(base) : usVolume(base);
  return q.base_unit === "g" ? metricMass(base) : metricVolume(base, q.is_liquid, q.density_g_per_ml);
}

export function displayText(d: Display): string {
  return d.unit ? `${d.amount} ${d.unit}` : d.amount;
}
