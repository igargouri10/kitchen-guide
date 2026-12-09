/**
 * Barcode (GTIN) validation. Shared by the scan dialog and the lookup route.
 * Lengths 8, 12, 13 and 14 are the GS1 formats (EAN-8, UPC-A, EAN-13, GTIN-14); they all use the
 * same mod-10 check digit. Digit counts 9 to 11 have no standard check, so they are rejected.
 */

export type BarcodeCheck = { ok: true; code: string } | { ok: false; reason: string };

/** Strip spaces and dashes people type or paste. */
export function cleanCode(raw: string): string {
  return raw.replace(/[\s-]/g, "");
}

/** GS1 mod-10: from the right (skipping the check digit) weights alternate 3, 1, 3, 1 ... */
export function gtinChecksumOk(code: string): boolean {
  if (!/^\d+$/.test(code) || code.length < 2) return false;
  const digits = [...code].map(Number);
  const check = digits.pop() as number;
  let sum = 0;
  digits.reverse().forEach((d, i) => { sum += d * (i % 2 === 0 ? 3 : 1); });
  return (10 - (sum % 10)) % 10 === check;
}

export function validateBarcode(raw: string): BarcodeCheck {
  const code = cleanCode(raw);
  if (!/^\d+$/.test(code)) return { ok: false, reason: "A barcode has digits only." };
  if (code.length < 8 || code.length > 14) return { ok: false, reason: "A barcode has 8 to 14 digits." };
  if (![8, 12, 13, 14].includes(code.length)) {
    return { ok: false, reason: "Most barcodes have 8, 12 or 13 digits. Check for a missing digit." };
  }
  if (!gtinChecksumOk(code)) return { ok: false, reason: "The last digit doesn't match. Check for a typo." };
  return { ok: true, code };
}

/** Same product, different padding: UPC-A 12 digits is EAN-13 with a leading 0, and so on. */
export function sameGtin(a: string, b: string): boolean {
  return a.replace(/^0+/, "") === b.replace(/^0+/, "") && a.replace(/^0+/, "") !== "";
}
