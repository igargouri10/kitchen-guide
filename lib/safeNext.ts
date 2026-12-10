/** A same-site path to send the user to after sign-in; anything else falls back to /receipts. */
export function safeNext(next: string | null | undefined, fallback = "/receipts"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
