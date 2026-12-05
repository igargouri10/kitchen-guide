"use client";

import { useCallback, useSyncExternalStore } from "react";

/*
 * Small JSON values kept in this browser's localStorage, shared by every component that reads
 * the same key. Nothing here is sent to a server.
 */
const listeners = new Map<string, Set<() => void>>();
const cache = new Map<string, { raw: string | null; value: unknown }>();

function read<T>(key: string, parse: (x: unknown) => T | null, fallback: T): T {
  let raw: string | null = null;
  try { raw = localStorage.getItem(key); } catch { /* storage blocked */ }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value as T;
  let value: T = fallback;
  try { if (raw) value = parse(JSON.parse(raw)) ?? fallback; } catch { /* bad JSON: use fallback */ }
  cache.set(key, { raw, value });
  return value;
}

export function writeLocal(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* storage blocked */ }
  listeners.get(key)?.forEach((l) => l());
}

export function useLocal<T>(key: string, parse: (x: unknown) => T | null, fallback: T): [T, (v: T | null) => void] {
  const subscribe = useCallback((l: () => void) => {
    const set = listeners.get(key) ?? new Set();
    set.add(l);
    listeners.set(key, set);
    window.addEventListener("storage", l);
    return () => { set.delete(l); window.removeEventListener("storage", l); };
  }, [key]);
  const value = useSyncExternalStore(subscribe, () => read(key, parse, fallback), () => fallback);
  const set = useCallback((v: T | null) => writeLocal(key, v), [key]);
  return [value, set];
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
export { isObj };
