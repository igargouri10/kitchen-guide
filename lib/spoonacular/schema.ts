import { z } from "zod";

/** Cuisines the search box offers: our five kitchens first, then a few more Spoonacular supports. */
export const CUISINES = [
  "American", "Chinese", "French", "Greek", "Indian", "Italian", "Japanese",
  "Korean", "Mediterranean", "Mexican", "Middle Eastern", "Thai", "Vietnamese",
] as const;

export const RESULT_COUNT = 12;

/** Words people type for food: letters, digits, spaces and a little punctuation. */
const QUERY_CHARS = /^[\p{L}\p{N}\s'’,.&-]+$/u;

export const searchParamsSchema = z.object({
  q: z.string().trim().min(2, "Type at least 2 letters.").max(60, "Keep the search under 60 characters.")
    .regex(QUERY_CHARS, "Use letters and numbers only."),
  cuisine: z.enum(CUISINES).optional(),
});
export type SearchParams = z.infer<typeof searchParamsSchema>;

/** One result. This is everything we keep from Spoonacular: id, title, image, plus a link we build. */
export interface OnlineRecipe {
  id: number;
  title: string;
  imageUrl: string | null;
  url: string;
}

const IMAGE_HOST = "https://img.spoonacular.com/";

/** Spoonacular's public page for a recipe; the slug is cosmetic, the trailing id picks the recipe. */
export function recipePageUrl(id: number, title: string): string {
  const slug = title.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return `https://spoonacular.com/recipes/${slug ? `${slug}-` : ""}${id}`;
}

/**
 * Keep only id, title and image URL from a complexSearch response (the fields Spoonacular's terms
 * let us keep). Anything else in the payload is dropped; malformed rows are skipped.
 */
export function mapResults(raw: unknown): OnlineRecipe[] {
  const rows = (raw as { results?: unknown } | null)?.results;
  if (!Array.isArray(rows)) return [];
  const out: OnlineRecipe[] = [];
  for (const r of rows.slice(0, RESULT_COUNT)) {
    if (typeof r !== "object" || r === null) continue;
    const { id, title, image } = r as Record<string, unknown>;
    if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) continue;
    if (typeof title !== "string" || !title.trim()) continue;
    const clean = title.trim().slice(0, 200);
    out.push({
      id,
      title: clean,
      imageUrl: typeof image === "string" && image.startsWith(IMAGE_HOST) ? image : null,
      url: recipePageUrl(id, clean),
    });
  }
  return out;
}

/** Same query, same cache entry: lowercase, single spaces. */
export function normalizeQuery(q: string): string {
  return q.trim().toLowerCase().replace(/\s+/g, " ");
}
