import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

function supabaseOrigins(): { http: string[]; ws: string[] } {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return { http: [], ws: [] };
  try {
    const u = new URL(raw);
    return { http: [u.origin], ws: [`wss://${u.host}`, `ws://${u.host}`] };
  } catch {
    return { http: [], ws: [] };
  }
}

const sb = supabaseOrigins();

// Strict CSP. Fonts are self-hosted by next/font, so no Google font hosts are allowed.
// script-src keeps 'unsafe-inline' because Next injects inline bootstrap scripts and a
// nonce needs dynamic rendering on every page; revisit with a nonce proxy in a later milestone.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  ["img-src 'self' data: blob: https://i.ytimg.com https://www.kroger.com https://images.openfoodfacts.org https://img.spoonacular.com", ...sb.http].join(" "),
  "font-src 'self'",
  ["connect-src 'self'", ...sb.http, ...(isDev ? sb.ws : sb.ws.filter((w) => w.startsWith("wss")))].join(" "),
  "frame-src https://www.youtube-nocookie.com https://www.youtube.com",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), interest-cohort=()" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
