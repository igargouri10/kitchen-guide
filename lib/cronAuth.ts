import { createHash, timingSafeEqual } from "node:crypto";

/** Compare a presented secret with the expected one in constant time (hashes first: equal length). */
export function secretMatches(presented: string | null | undefined, expected: string | null | undefined): boolean {
  if (!presented || !expected) return false;
  const a = createHash("sha256").update(presented).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/** "Authorization: Bearer <secret>" -> the secret, or null. */
export function bearerToken(header: string | null): string | null {
  const m = /^Bearer (.+)$/.exec(header ?? "");
  return m ? m[1] : null;
}
