import { publicDb } from "./supabase";
import type { BaseUnit } from "./units";

export interface RecipeCard {
  slug: string;
  title: string;
  description: string | null;
  prep_minutes: number | null;
  cook_minutes: number | null;
  diet_tags: string[];
}

export interface CuisineSection {
  slug: string;
  name: string;
  recipes: RecipeCard[];
}

export interface RecipeIngredient {
  name: string;
  qty_base: number;
  base_unit: BaseUnit;
  display_unit: string;
  density_g_per_ml: number | null;
  is_liquid: boolean;
  note: string | null;
  optional: boolean;
}

export interface RecipeStep {
  step_no: number;
  body: string;
  timer_minutes: number | null;
  photo_url: string | null;
  photo_alt: string | null;
  yt_video_id: string | null;
  yt_start_s: number | null;
}

export interface RecipeDetail {
  slug: string;
  title: string;
  description: string | null;
  servings: number;
  prep_minutes: number | null;
  cook_minutes: number | null;
  diet_tags: string[];
  allergens: string[];
  yt_video_id: string | null;
  cuisine: { slug: string; name: string };
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
}

const CUISINE_ORDER = ["italian", "mexican", "indian", "tunisian", "american"];

/** All recipes grouped by cuisine. Returns null when the database is unreachable. */
export async function getCuisineSections(): Promise<CuisineSection[] | null> {
  const db = publicDb();
  if (!db) return null;
  const { data, error } = await db
    .from("cuisines")
    .select("slug, name, recipes(slug, title, description, prep_minutes, cook_minutes, diet_tags)")
    .order("title", { referencedTable: "recipes" });
  if (error || !data) return null;
  return (data as CuisineSection[])
    .filter((c) => c.recipes.length > 0)
    .sort((a, b) => CUISINE_ORDER.indexOf(a.slug) - CUISINE_ORDER.indexOf(b.slug));
}

export async function getRecipe(slug: string): Promise<RecipeDetail | null> {
  if (!/^[a-z0-9-]{1,100}$/.test(slug)) return null;
  const db = publicDb();
  if (!db) return null;
  const { data, error } = await db.rpc("recipe_detail", { p_slug: slug });
  if (error || !data) return null;
  return data as RecipeDetail;
}

export async function getRecipeSlugs(): Promise<string[]> {
  const db = publicDb();
  if (!db) return [];
  const { data, error } = await db.from("recipes").select("slug");
  if (error || !data) return [];
  return data.map((r: { slug: string }) => r.slug);
}

export function totalMinutes(r: { prep_minutes: number | null; cook_minutes: number | null }): number {
  return (r.prep_minutes ?? 0) + (r.cook_minutes ?? 0);
}

/** Compact data for every recipe, for the pantry matcher. One read per recipe, cached by the page. */
export async function getPantryRecipes(): Promise<import("./pantry").PantryRecipe[] | null> {
  const slugs = await getRecipeSlugs();
  if (slugs.length === 0) return null;
  const details = await Promise.all(slugs.map(getRecipe));
  return details
    .filter((d): d is RecipeDetail => d !== null)
    .map((d) => ({
      slug: d.slug,
      title: d.title,
      cuisine: d.cuisine.name,
      minutes: totalMinutes(d),
      diet_tags: d.diet_tags,
      ingredients: d.ingredients.map((i) => ({ name: i.name, optional: i.optional })),
    }));
}
