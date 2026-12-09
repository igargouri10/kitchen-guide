import { guessSchema } from "./schema";

export type Candidate = { product_id: string; name: string };
/** One entry from app.match_receipt_lines (alias or trigram hit, or candidates for the LLM). */
export type DbMatch = {
  method: "alias" | "fuzzy" | null;
  product_id?: string;
  product_name?: string;
  score?: number;
  candidates?: Candidate[];
};
export type Suggestion = {
  productId: string | null;
  productName: string | null;
  method: "alias" | "fuzzy" | "llm" | "none";
  confidence: number;
};

export const LLM_CONFIDENCE = 0.4;

export function suggestionFromDb(m: DbMatch | undefined): Suggestion {
  if (m?.method === "alias" && m.product_id) {
    return { productId: m.product_id, productName: m.product_name ?? null, method: "alias", confidence: 0.95 };
  }
  if (m?.method === "fuzzy" && m.product_id) {
    const score = Math.min(Math.max(Number(m.score ?? 0.5), 0), 0.9);
    return { productId: m.product_id, productName: m.product_name ?? null, method: "fuzzy", confidence: score };
  }
  return { productId: null, productName: null, method: "none", confidence: 0 };
}

/** Lines the database could not match but for which it has candidates: the LLM picks among them. */
export function linesNeedingGuess(matches: Array<DbMatch | undefined>): number[] {
  const out: number[] = [];
  matches.forEach((m, i) => {
    if (m && m.method === null && (m.candidates?.length ?? 0) > 0) out.push(i);
  });
  return out;
}

/**
 * Accept the model's guesses only when the product id is one of that line's candidates.
 * Anything else (invented ids, other lines' products, bad shape) is dropped.
 */
export function applyGuesses(
  suggestions: Suggestion[],
  matches: Array<DbMatch | undefined>,
  needing: number[],
  modelJson: unknown,
): Suggestion[] {
  const parsed = guessSchema.safeParse(modelJson);
  if (!parsed.success) return suggestions;
  const next = suggestions.slice();
  for (const g of parsed.data.guesses) {
    const lineIndex = needing[g.index];
    if (lineIndex === undefined || !g.product_id) continue;
    const cand = matches[lineIndex]?.candidates?.find((c) => c.product_id === g.product_id);
    if (!cand || next[lineIndex].method !== "none") continue;
    next[lineIndex] = { productId: cand.product_id, productName: cand.name, method: "llm", confidence: LLM_CONFIDENCE };
  }
  return next;
}
