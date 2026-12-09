import { describe, expect, it } from "vitest";
import { cleanCode, gtinChecksumOk, sameGtin, validateBarcode } from "./barcode";

describe("gtinChecksumOk", () => {
  it("accepts real EAN-13, UPC-A, EAN-8 and GTIN-14 codes", () => {
    expect(gtinChecksumOk("5449000000996")).toBe(true); // Coca-Cola EAN-13
    expect(gtinChecksumOk("3017620422003")).toBe(true); // Nutella EAN-13
    expect(gtinChecksumOk("036000291452")).toBe(true); // UPC-A (GS1 example)
    expect(gtinChecksumOk("73513537")).toBe(true); // EAN-8
    expect(gtinChecksumOk("10036000291459")).toBe(true); // GTIN-14
  });
  it("rejects a wrong check digit and non-digits", () => {
    expect(gtinChecksumOk("5449000000995")).toBe(false);
    expect(gtinChecksumOk("036000291453")).toBe(false);
    expect(gtinChecksumOk("73513538")).toBe(false);
    expect(gtinChecksumOk("54490000009a6")).toBe(false);
    expect(gtinChecksumOk("")).toBe(false);
  });
});

describe("validateBarcode", () => {
  it("accepts and cleans spaces and dashes", () => {
    expect(validateBarcode(" 5449 0000-00996 ")).toEqual({ ok: true, code: "5449000000996" });
    expect(cleanCode("0 36000 29145 2")).toBe("036000291452");
  });
  it("rejects wrong length, characters and checksum with a reason", () => {
    for (const bad of ["", "1234567", "123456789012345", "12345678901", "abc45678", "5449000000995", "036000291453"]) {
      const r = validateBarcode(bad);
      expect(r.ok, bad).toBe(false);
      if (!r.ok) expect(r.reason.length).toBeGreaterThan(5);
    }
  });
  it("rejects injection-looking input", () => {
    expect(validateBarcode("../../etc/passwd").ok).toBe(false);
    expect(validateBarcode("5449000000996?x=1").ok).toBe(false);
  });
});

describe("sameGtin", () => {
  it("ignores leading-zero padding", () => {
    expect(sameGtin("036000291452", "0036000291452")).toBe(true);
    expect(sameGtin("036000291452", "5449000000996")).toBe(false);
    expect(sameGtin("0", "00")).toBe(false);
  });
});
