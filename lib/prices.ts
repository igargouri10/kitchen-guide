import { publicDb } from "./supabase";

export interface PriceProduct {
  product_id: string;
  name: string;
  n_regions: number;
  min_price: number;
  max_price: number;
  latest_date: string;
}

export type RegionPrice = {
  region: string | null;
  chain: string;
  banner: string | null;
  city: string | null;
  cheapest_price: number;
  region_median_price: number;
  is_promo: boolean;
  n_stores: number;
  observed_date: string;
  unit_price_per_base: number | null;
  base_unit: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Products whose name contains the query. [] for short or over-long queries. */
export async function searchProducts(query: string, limit = 20): Promise<PriceProduct[]> {
  const q = query.trim();
  if (q.length < 2 || q.length > 60) return [];
  const db = publicDb();
  if (!db) return [];
  const { data, error } = await db.rpc("price_search", { p_query: q, p_limit: limit });
  if (error || !Array.isArray(data)) return [];
  return data as PriceProduct[];
}

/** Cheapest price for one product in each state where it was seen. */
export async function regionPrices(productId: string): Promise<RegionPrice[]> {
  if (!UUID.test(productId)) return [];
  const db = publicDb();
  if (!db) return [];
  const { data, error } = await db.rpc("cheapest_by_region", { p_product_id: productId });
  if (error || !Array.isArray(data)) return [];
  return data as RegionPrice[];
}

/** Example searches shown before the user types; everyday staples people recognise. */
export const STARTER_SEARCHES = ["bananas", "whole milk", "eggs", "white bread", "white rice", "olive oil"];
