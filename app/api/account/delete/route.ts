import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/rateLimit";
import { adminDb, currentUser } from "@/lib/supabaseServer";

export const runtime = "nodejs";

/**
 * POST /api/account/delete { confirm: "DELETE" } — removes the user's storage objects, then the
 * auth user. Every app row (prefs, pantry, receipts, lines) is ON DELETE CASCADE from auth.users.
 */
export async function POST(req: Request) {
  const session = await currentUser();
  const admin = adminDb();
  if (!session || !admin) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const rl = rateLimit(`account-delete:${session.user.id}`, 3, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "Try again in a minute." }, { status: 429 });

  let body: { confirm?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    /* handled below */
  }
  if (body.confirm !== "DELETE") return NextResponse.json({ error: "Type DELETE to confirm." }, { status: 400 });

  const uid = session.user.id;
  const bucket = admin.storage.from("receipts");
  // Paths recorded in the database plus anything listed under the user's folder.
  const paths = new Set<string>();
  const rows = await admin.from("receipts").select("image_path").eq("user_id", uid).not("image_path", "is", null);
  rows.data?.forEach((r) => r.image_path && paths.add(r.image_path));
  for (let offset = 0; offset < 10_000; offset += 100) {
    const page = await bucket.list(uid, { limit: 100, offset });
    if (page.error || !page.data || page.data.length === 0) break;
    page.data.forEach((o) => paths.add(`${uid}/${o.name}`));
    if (page.data.length < 100) break;
  }
  if (paths.size > 0) {
    const rm = await bucket.remove([...paths]);
    if (rm.error) return NextResponse.json({ error: "Could not remove your files. Nothing was deleted." }, { status: 500 });
  }
  const del = await admin.auth.admin.deleteUser(uid);
  if (del.error) return NextResponse.json({ error: "Could not delete the account. Please try again." }, { status: 500 });
  await session.db.auth.signOut();
  return NextResponse.json({ ok: true, removedFiles: paths.size });
}
