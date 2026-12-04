import { createClient } from "@supabase/supabase-js";

// Server-side, read-only client with the publishable (anon) key. Only the `app` schema is exposed,
// and anon can read just the public recipe tables and call app.recipe_detail().
function makeClient(url: string, key: string) {
  return createClient(url, key, {
    db: { schema: "app" },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

let client: ReturnType<typeof makeClient> | null = null;

export function publicDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  client ??= makeClient(url, key);
  return client;
}
