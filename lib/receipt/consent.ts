/** Exact wording from the design (section 7). The checkbox stays unticked until the user ticks it. */
export const GEMINI_CONSENT_TEXT =
  "Your receipt image is processed by Google Gemini (free tier). Google may review it and use it to improve its AI models. Don't upload receipts that show card numbers or other sensitive details.";

/** The upload form sends consent=yes only when the box is ticked. Anything else blocks the upload. */
export function hasGeminiConsent(value: FormDataEntryValue | null | undefined): boolean {
  return value === "yes";
}
