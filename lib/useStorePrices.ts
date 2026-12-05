"use client";

import { useEffect, useMemo, useState } from "react";
import { withStorePrices, type GroceryMap, type PlanStore, type PriceTable, type ShelfPrice } from "./plan";

export type ShelfStatus = "none" | "loading" | "ready" | "error";

// One fetch per store per page view; the server caches each store's prices for a day.
const cache = new Map<string, Promise<Record<string, ShelfPrice>>>();

export function loadShelf(storeId: string): Promise<Record<string, ShelfPrice>> {
  let p = cache.get(storeId);
  if (!p) {
    p = fetch(`/api/local/shelf?store=${storeId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("unavailable"))))
      .then((j: { shelf: Record<string, ShelfPrice> }) => j.shelf);
    p.catch(() => cache.delete(storeId));
    cache.set(storeId, p);
  }
  return p;
}

/**
 * The price table with today's prices at the shopper's own store laid over it. Until those
 * arrive (or when no store was picked) it is the daily state table.
 */
export function useStorePrices(
  store: PlanStore | undefined, state: string, table: PriceTable, map: GroceryMap,
): { table: PriceTable; status: ShelfStatus } {
  const [got, setGot] = useState<{ id: string; shelf: Record<string, ShelfPrice> | null } | null>(null);
  const storeId = store?.id;
  useEffect(() => {
    if (!storeId) return;
    let live = true;
    loadShelf(storeId).then(
      (shelf) => { if (live) setGot({ id: storeId, shelf }); },
      () => { if (live) setGot({ id: storeId, shelf: null }); },
    );
    return () => { live = false; };
  }, [storeId]);
  return useMemo(() => {
    if (!store) return { table, status: "none" as const };
    if (!got || got.id !== store.id) return { table, status: "loading" as const };
    if (!got.shelf) return { table, status: "error" as const };
    return { table: withStorePrices(table, map, state, got.shelf, store), status: "ready" as const };
  }, [store, got, table, map, state]);
}
