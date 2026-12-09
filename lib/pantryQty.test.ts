import { describe, expect, it } from "vitest";
import { addQty, parseQty } from "./pantryQty";

describe("pantryQty", () => {
  it("parses only sane counts", () => {
    expect(parseQty(JSON.stringify({ milk: 2, bad: -1, frac: 1.5, str: "3", big: 500 }))).toEqual({ milk: 2, big: 99 });
    expect(parseQty("not json")).toEqual({});
    expect(parseQty("[1]")).toEqual({});
    expect(parseQty(null)).toEqual({});
  });
  it("adds to an existing count and clamps", () => {
    expect(addQty({ milk: 2 }, "milk", 3)).toEqual({ milk: 5 });
    expect(addQty({}, "milk", 0)).toEqual({ milk: 1 });
    expect(addQty({ milk: 98 }, "milk", 50)).toEqual({ milk: 99 });
  });
});
