/**
 * Maps a store product ("Kroger 2% Reduced Fat Milk") to one of our canonical ingredient names.
 * Pure and offline. The candidates are the ingredient names the pantry knows (the recipes' names,
 * which include the entries in content/ingredients.csv). The user always confirms the result.
 */

export interface IngredientMatch {
  name: string;
  /** "name": the ingredient's own words are in the product name. "alias": a shop-name synonym. */
  via: "name" | "alias";
}

/** Shop words that say nothing about which ingredient it is. */
const NOISE = new Set([
  "organic", "natural", "original", "classic", "premium", "pure", "real", "grade", "brand", "value",
  "family", "size", "pack", "bottle", "jar", "can", "bag", "box", "carton", "pouch", "fl", "oz", "lb",
  "lbs", "ct", "count", "gal", "gallon", "ml", "l", "g", "kg", "pk", "the", "and", "of", "no", "a", "style",
  "reduced", "fat", "low", "lowfat", "nonfat", "light", "lite", "vitamin", "d",
]);

const WATER = new Set(["water", "warm water", "boiling water"]);

/** Alias entries: shop phrase → ingredient, unless a word from `not` sits in the name. */
const ALIASES: Array<{ phrase: string; to: string; not?: string[] }> = [
  { phrase: "milk", to: "whole milk", not: ["coconut", "almond", "oat", "soy", "rice", "chocolate", "cashew", "condensed", "evaporated", "buttermilk", "powder"] },
  { phrase: "butter", to: "unsalted butter", not: ["peanut", "almond", "cocoa", "shea", "cashew", "apple", "sun", "butterscotch"] },
  { phrase: "egg", to: "large egg", not: ["noodle", "roll", "substitute", "nog"] },
  { phrase: "sugar", to: "granulated sugar", not: ["brown", "powder", "confectioner", "free", "cane"] },
  { phrase: "salt", to: "kosher salt", not: ["unsalted", "garlic", "celery", "onion", "pepper"] },
  { phrase: "flour", to: "all-purpose flour", not: ["whole wheat", "bread", "almond", "coconut", "corn", "rice"] },
  { phrase: "yogurt", to: "plain yogurt", not: ["vanilla", "strawberry", "blueberry", "peach", "cherry", "drink"] },
  { phrase: "heavy whipping cream", to: "heavy cream" },
  { phrase: "whipping cream", to: "heavy cream" },
  { phrase: "parmigiano reggiano", to: "parmesan cheese" },
  { phrase: "parmesan", to: "parmesan cheese" },
  { phrase: "pecorino romano", to: "pecorino romano cheese" },
  { phrase: "crushed tomato", to: "canned crushed tomato" },
  { phrase: "crushed red pepper", to: "red pepper flakes" },
  { phrase: "tomato puree", to: "tomato paste" },
  { phrase: "bread crumb", to: "breadcrumbs" },
  { phrase: "panko", to: "breadcrumbs" },
  { phrase: "cocoa powder", to: "unsweetened cocoa powder" },
  { phrase: "chocolate chip", to: "semisweet chocolate chip", not: ["white", "milk", "dark"] },
  { phrase: "chicken stock", to: "chicken broth" },
  { phrase: "vegetable stock", to: "vegetable broth" },
  { phrase: "beef stock", to: "beef broth" },
  { phrase: "canola oil", to: "vegetable oil" },
  { phrase: "garbanzo bean", to: "chickpea" },
  { phrase: "cornmeal", to: "yellow cornmeal" },
  { phrase: "paprika", to: "sweet paprika", not: ["smoked", "hot"] },
  { phrase: "turmeric", to: "ground turmeric" },
  { phrase: "cinnamon", to: "ground cinnamon" },
  { phrase: "worcestershire", to: "worcestershire sauce" },
  { phrase: "vanilla", to: "vanilla extract", not: ["ice", "yogurt", "milk", "almond", "bean", "wafer", "cookie"] },
];

/** Lowercase, drop accents and punctuation, singularize plurals ("tomatoes" → "tomato"). */
export function tokenize(text: string): string[] {
  return text
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/(\d)\s*%/g, " ")        // "2%"
    .replace(/'/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map(singular);
}

function singular(w: string): string {
  if (w.length <= 3 || /(ss|us|is)$/.test(w)) return w;
  if (w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (/(oes|ches|shes|xes)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith("s")) return w.slice(0, -1);
  return w;
}

/** Product name as tokens with numbers, sizes, brand words and shop noise removed. */
function productTokens(name: string, brand?: string): string[] {
  // "Tuna in Water", "Beans with Salt": what comes after is not the product.
  const head = name.split(/\s(?:in|with|packed in)\s/i)[0];
  const brandTokens = new Set(brand ? tokenize(brand) : []);
  return tokenize(head).filter((t) => !/^\d/.test(t) && !NOISE.has(t) && !brandTokens.has(t));
}

function containsRun(hay: string[], needle: string[]): number {
  if (needle.length === 0) return -1;
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}

export function matchIngredient(
  productName: string,
  candidates: readonly string[],
  brand?: string,
): IngredientMatch | null {
  const tokens = productTokens(productName, brand);
  if (tokens.length === 0) return null;
  // Plain water is a pantry basic, never a product ("Sparkling Water", "Coconut Water").
  const available = new Map(candidates.filter((c) => !WATER.has(c)).map((c) => [c, tokenize(c)]));

  // 1. The ingredient's own name appears in the product name; the longest name wins.
  // A one-word ingredient must be the last word ("Fresh Garlic" yes, "Garlic Powder" no).
  let best: { name: string; len: number } | null = null;
  for (const [name, toks] of available) {
    const at = containsRun(tokens, toks);
    if (at < 0) continue;
    if (toks.length === 1 && at !== tokens.length - 1) continue;
    if (!best || toks.length > best.len) best = { name, len: toks.length };
  }
  if (best) return { name: best.name, via: "name" };

  // 2. A shop-name synonym; the longest phrase wins.
  const aliases = [...ALIASES].sort((a, b) => b.phrase.length - a.phrase.length);
  for (const a of aliases) {
    if (!available.has(a.to)) continue;
    if (containsRun(tokens, tokenize(a.phrase)) < 0) continue;
    if (a.not?.some((w) => containsRun(tokens, tokenize(w)) >= 0)) continue;
    return { name: a.to, via: "alias" };
  }
  return null;
}
