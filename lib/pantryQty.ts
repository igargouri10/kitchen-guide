/** How many packages of each ingredient the user said they have (set when a barcode is added). */

export type Qty = Record<string, number>;
export const QTY_KEY = "kg.pantry.qty";
export const QTY_MAX = 99;

export function parseQty(raw: string | null): Qty {
  try {
    const v: unknown = raw ? JSON.parse(raw) : {};
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: Qty = {};
    for (const [k, n] of Object.entries(v).slice(0, 60)) {
      if (typeof n === "number" && Number.isInteger(n) && n > 0) out[k] = Math.min(n, QTY_MAX);
    }
    return out;
  } catch { return {}; }
}

export function addQty(qty: Qty, name: string, n: number): Qty {
  const add = Math.max(1, Math.min(QTY_MAX, Math.round(n)));
  return { ...qty, [name]: Math.min(QTY_MAX, (qty[name] ?? 0) + add) };
}
