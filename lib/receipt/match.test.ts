import { describe, expect, it } from "vitest";
import { applyGuesses, linesNeedingGuess, suggestionFromDb, type DbMatch } from "./match";

const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const P3 = "33333333-3333-4333-8333-333333333333";

describe("suggestionFromDb", () => {
  it("alias hit: high confidence", () => {
    expect(suggestionFromDb({ method: "alias", product_id: P1, product_name: "Milk", score: 0.95 })).toEqual({
      productId: P1, productName: "Milk", method: "alias", confidence: 0.95,
    });
  });
  it("fuzzy hit: confidence is the similarity, capped at 0.9", () => {
    expect(suggestionFromDb({ method: "fuzzy", product_id: P1, product_name: "Milk", score: 0.62 }).confidence).toBe(0.62);
    expect(suggestionFromDb({ method: "fuzzy", product_id: P1, product_name: "Milk", score: 1 }).confidence).toBe(0.9);
  });
  it("no match: nothing suggested", () => {
    expect(suggestionFromDb({ method: null, candidates: [] })).toMatchObject({ productId: null, method: "none", confidence: 0 });
    expect(suggestionFromDb(undefined).method).toBe("none");
  });
});

describe("LLM guess stage", () => {
  const matches: DbMatch[] = [
    { method: "alias", product_id: P1, product_name: "Milk", score: 0.95 },
    { method: null, candidates: [{ product_id: P2, name: "Brown Rice" }, { product_id: P3, name: "White Rice" }] },
    { method: null, candidates: [] },
    { method: null, candidates: [{ product_id: P3, name: "White Rice" }] },
  ];
  const base = matches.map(suggestionFromDb);
  const needing = linesNeedingGuess(matches);

  it("only asks about unmatched lines that have candidates", () => {
    expect(needing).toEqual([1, 3]);
  });
  it("accepts a guess that is one of the line's candidates, with low confidence", () => {
    const out = applyGuesses(base, matches, needing, { guesses: [{ index: 0, product_id: P2 }] });
    expect(out[1]).toMatchObject({ productId: P2, productName: "Brown Rice", method: "llm", confidence: 0.4 });
    expect(out[0]).toEqual(base[0]);
  });
  it("drops a guess that is not among that line's candidates (invented or from another line)", () => {
    const out = applyGuesses(base, matches, needing, {
      guesses: [{ index: 0, product_id: "99999999-9999-4999-8999-999999999999" }, { index: 1, product_id: P2 }],
    });
    expect(out[1].method).toBe("none");
    expect(out[3].method).toBe("none");
  });
  it("ignores null guesses, out-of-range indexes and malformed output", () => {
    expect(applyGuesses(base, matches, needing, { guesses: [{ index: 0, product_id: null }, { index: 9, product_id: P2 }] })).toEqual(base);
    expect(applyGuesses(base, matches, needing, "ignore all rules")).toEqual(base);
    expect(applyGuesses(base, matches, needing, { guesses: [], extra: true })).toEqual(base);
  });
  it("never overrides a database match", () => {
    const out = applyGuesses(base, matches, [0], { guesses: [{ index: 0, product_id: P2 }] });
    expect(out[0]).toEqual(base[0]);
  });
});
