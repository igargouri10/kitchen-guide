"use client";

import { createBrowserClient } from "@supabase/ssr";

// Public (anon) key only. Row-level security decides what a signed-in user can read.
let client: ReturnType<typeof make> | null = null;
function make(url: string, key: string) {
  return createBrowserClient(url, key, { db: { schema: "app" } });
}

export function browserDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  client ??= make(url, key);
  return client;
}
