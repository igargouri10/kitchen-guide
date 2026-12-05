"use client";

import { useSyncExternalStore } from "react";
import { useLocal } from "./localStore";

export type ColorMode = "light" | "dark";

const parse = (x: unknown): ColorMode | null => (x === "light" || x === "dark" ? x : null);

const query = "(prefers-color-scheme: dark)";
function subscribeSystem(l: () => void) {
  const m = window.matchMedia(query);
  m.addEventListener("change", l);
  return () => m.removeEventListener("change", l);
}

/**
 * Light or dark: the visitor's own choice if they made one (kept in this browser),
 * otherwise their system setting. Dark on the server, matching the original design.
 */
export function useColorMode(): [ColorMode, (m: ColorMode) => void] {
  const [chosen, setChosen] = useLocal<ColorMode | null>("kg.theme", parse, null);
  const systemDark = useSyncExternalStore(subscribeSystem, () => window.matchMedia(query).matches, () => true);
  return [chosen ?? (systemDark ? "dark" : "light"), setChosen];
}
