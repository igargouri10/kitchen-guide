import { describe, expect, it } from "vitest";
import { GEMINI_CONSENT_TEXT, hasGeminiConsent } from "./consent";

describe("Gemini consent", () => {
  it("uses the exact text from the design", () => {
    expect(GEMINI_CONSENT_TEXT).toBe(
      "Your receipt image is processed by Google Gemini (free tier). Google may review it and use it to improve its AI models. Don't upload receipts that show card numbers or other sensitive details.",
    );
  });
  it("counts only an explicit yes", () => {
    expect(hasGeminiConsent("yes")).toBe(true);
    for (const v of [null, undefined, "", "on", "true", "no", "YES", "1"]) expect(hasGeminiConsent(v as never)).toBe(false);
  });
});
