import { NextResponse } from "next/server";
import { adminDb, currentUser } from "@/lib/supabaseServer";

export const runtime = "nodejs";

/** DELETE /api/receipts/:id — discard one of your own receipts (row, lines and image). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await currentUser();
  const admin = adminDb();
  if (!session || !admin) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  // RLS: the user's own client only sees their own rows.
  const own = await session.db.from("receipts").select("id, image_path").eq("id", id).maybeSingle();
  if (!own.data) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (own.data.image_path) await admin.storage.from("receipts").remove([own.data.image_path]);
  const del = await admin.from("receipts").delete().eq("id", id).eq("user_id", session.user.id);
  if (del.error) return NextResponse.json({ error: "Could not discard the receipt." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
