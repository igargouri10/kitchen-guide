/** A same-site path to send the user to after sign-in; anything else falls back to /receipts. */
export function safeNext(next: string | null | undefined, fallback = "/receipts"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  // `new URL()` strips tabs/newlines, so e.g. "/\t/evil.com" would resolve off-site.
  // Reject any control char or backslash before this value reaches a URL parser.
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  return next;
}
