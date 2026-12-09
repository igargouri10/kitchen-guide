import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Route handlers only. Two clients:
//   * userDb(): the signed-in user's own session (anon key + their cookies). Row-level security
//     applies, so it can only ever see that user's rows.
//   * adminDb(): the service-role key. It bypasses RLS and is used ONLY for the server-owned steps
//     (receipt writes, storage, account deletion), always with the user id taken from the verified
//     session, never from the request body. The key is never sent to the browser.

export function supabaseUrl(): string | undefined {
  return process.env.NEXT_PUBLIC_SUPABASE_URL;
}

export async function userDb() {
  const url = supabaseUrl();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const store = await cookies();
  return createServerClient(url, key, {
    db: { schema: "app" },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          /* called from a context that cannot set cookies */
        }
      },
    },
  });
}

let admin: ReturnType<typeof makeAdmin> | null = null;
function makeAdmin(url: string, key: string) {
  return createClient(url, key, { db: { schema: "app" }, auth: { persistSession: false, autoRefreshToken: false } });
}

export function adminDb() {
  const url = supabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  admin ??= makeAdmin(url, key);
  return admin;
}

/** The verified user for this request (asks the auth server; a forged cookie fails), or null. */
export async function currentUser() {
  const db = await userDb();
  if (!db) return null;
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) return null;
  return { user: data.user, db };
}
