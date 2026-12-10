import { NextResponse } from "next/server";
import { userDb } from "@/lib/supabaseServer";
import { safeNext } from "@/lib/safeNext";

/**
 * GET /auth/callback?code=...&next=/receipts
 * The sign-in email links here (through Supabase). The code is swapped for a session cookie
 * using the PKCE verifier the browser saved when the link was requested, so the link only
 * works in the browser that asked for it.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  if (code) {
    const db = await userDb();
    if (db) {
      const { error } = await db.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL(next, url.origin));
    }
  }
  return NextResponse.redirect(new URL("/signin?error=link", url.origin));
}
