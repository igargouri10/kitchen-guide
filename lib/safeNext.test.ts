import { describe, expect, it } from "vitest";
import { safeNext } from "./safeNext";

describe("safeNext", () => {
  it("keeps same-site paths", () => {
    expect(safeNext("/receipts")).toBe("/receipts");
    expect(safeNext("/account?tab=1")).toBe("/account?tab=1");
  });
  it("refuses other sites and odd values", () => {
    for (const v of [
      null, undefined, "", "https://evil.example", "//evil.example", "/\\evil.example", "receipts",
      "/\t/evil.example", "/\n/evil.example", "/\r/evil.example", "/\u0000/evil.example",
    ]) {
      expect(safeNext(v)).toBe("/receipts");
    }
  });
});
