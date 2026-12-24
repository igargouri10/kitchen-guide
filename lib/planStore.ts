"use client";

import { isObj, useLocal } from "./localStore";
import { GROCERY_SORTS, MOODS, type GrocerySort, type Mood, type PlanStore, type Prefs } from "./plan";
import type { Diet } from "./pantry";

/* What the planner keeps in this browser: the answers, the week, the shopping ticks, cooking notes. */

export interface SavedPlan {
  prefs: Prefs;
  /** One recipe slug per chosen day, in day order. */
  slugs: string[];
  seed: number;
  /** How many times each day has been swapped, so the next swap shows something new. */
  swaps: number[];
  createdAt: string;
}

export interface GroceryState { checked: string[]; extra: string[] }
export interface CookedNote { cookedAt: string | null; rating: number; notes: string }

const DIETS: Diet[] = ["any", "vegetarian", "vegan", "gluten-free", "dairy-free"];
const MOOD_SET = new Set(MOODS.map((m) => m.value));
const strings = (x: unknown, max: number) =>
  Array.isArray(x) ? x.filter((s): s is string => typeof s === "string").slice(0, max).map((s) => s.slice(0, 120)) : [];
const num = (x: unknown, lo: number, hi: number, d: number) =>
  typeof x === "number" && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d;

export function parsePrefs(x: unknown): Prefs | null {
  if (!isObj(x) || typeof x.zip !== "string" || typeof x.state !== "string") return null;
  const days = Array.isArray(x.days) ? [...new Set(x.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
  if (days.length === 0) return null;
  return {
    zip: x.zip.slice(0, 5),
    state: x.state.slice(0, 2),
    people: num(x.people, 1, 12, 2),
    days,
    budget: num(x.budget, 10, 1000, 80),
    moods: strings(x.moods, 3).filter((m): m is Mood => MOOD_SET.has(m as Mood)),
    diet: DIETS.includes(x.diet as Diet) ? (x.diet as Diet) : "any",
    hasOven: x.hasOven !== false,
    store: parseStore(x.store),
  };
}

function parseStore(x: unknown): PlanStore | undefined {
  if (!isObj(x) || typeof x.id !== "string" || !/^\d{8}$/.test(x.id)) return undefined;
  return { id: x.id, banner: typeof x.banner === "string" ? x.banner.slice(0, 40) : "Kroger", name: typeof x.name === "string" ? x.name.slice(0, 80) : "" };
}

function parsePlan(x: unknown): SavedPlan | null {
  if (!isObj(x)) return null;
  const prefs = parsePrefs(x.prefs);
  if (!prefs) return null;
  const slugs = strings(x.slugs, 7);
  return {
    prefs,
    slugs,
    seed: num(x.seed, 1, 2 ** 31, 1),
    swaps: Array.isArray(x.swaps) ? x.swaps.map((n) => num(n, 0, 1e6, 0)).slice(0, 7) : slugs.map(() => 0),
    createdAt: typeof x.createdAt === "string" ? x.createdAt : "",
  };
}

function parseGroceries(x: unknown): GroceryState | null {
  return isObj(x) ? { checked: strings(x.checked, 300), extra: strings(x.extra, 50) } : null;
}

function parseCooked(x: unknown): Record<string, CookedNote> | null {
  if (!isObj(x)) return null;
  const out: Record<string, CookedNote> = {};
  for (const [k, v] of Object.entries(x).slice(0, 200)) {
    if (!/^[a-z0-9-]{1,100}$/.test(k) || !isObj(v)) continue;
    out[k] = {
      cookedAt: typeof v.cookedAt === "string" ? v.cookedAt : null,
      rating: num(v.rating, 0, 5, 0),
      notes: typeof v.notes === "string" ? v.notes.slice(0, 2000) : "",
    };
  }
  return out;
}

const NO_GROCERIES: GroceryState = { checked: [], extra: [] };
const NO_COOKED: Record<string, CookedNote> = {};
const NO_PANTRY: string[] = [];

export const usePlan = () => useLocal<SavedPlan | null>("kg.plan", parsePlan, null);
export const useGroceries = () => useLocal<GroceryState>("kg.groceries", parseGroceries, NO_GROCERIES);
const parseSort = (x: unknown): GrocerySort | null => GROCERY_SORTS.find((s) => s.value === x)?.value ?? null;
/** How the shopper likes each aisle sorted. */
export const useGrocerySort = () => useLocal<GrocerySort>("kg.grocerySort", parseSort, "name");
export const useCooked = () => useLocal<Record<string, CookedNote>>("kg.cooked", parseCooked, NO_COOKED);
/** The "Cook from what I have" pantry: those items are left off the shopping list. */
export const usePantry = () => useLocal<string[]>("kg.pantry", (x) => strings(x, 60), NO_PANTRY);
