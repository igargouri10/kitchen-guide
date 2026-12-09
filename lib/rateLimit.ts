/**
 * Small per-IP fixed-window limiter. State is in this server instance's memory, so on a serverless
 * host each warm instance counts separately: it blunts loops and abuse, it is not a hard global cap.
 */
const hits = new Map<string, { count: number; resetAt: number }>();
const MAX_KEYS = 5000;

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): { ok: boolean; retryAfter: number } {
  if (hits.size > MAX_KEYS) {
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    if (hits.size > MAX_KEYS) hits.clear();
  }
  const cur = hits.get(key);
  if (!cur || cur.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfter: 0 };
  }
  cur.count += 1;
  return cur.count <= limit ? { ok: true, retryAfter: 0 } : { ok: false, retryAfter: Math.ceil((cur.resetAt - now) / 1000) };
}

export function resetRateLimits() { hits.clear(); }

/** Best-effort client address from proxy headers (Vercel sets x-forwarded-for). */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.headers.get("x-real-ip") || "unknown";
}
