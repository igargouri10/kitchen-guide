import { NextResponse } from "next/server";
import { currentUser } from "@/lib/supabaseServer";

export const runtime = "nodejs";

/** GET /api/account/export — everything we hold about the signed-in user, as one JSON file. */
export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { db, user } = session;
  // Row-level security limits each query to the user's own rows.
  const [prefs, pantry, receipts, lines] = await Promise.all([
    db.from("user_prefs").select("*"),
    db.from("pantry_items").select("*"),
    db.from("receipts").select("id, store_id, store_name, store_address, purchased_on, status, created_at, image_deleted_at, gemini_consent_at"),
    db.from("receipt_lines").select("*"),
  ]);
  if (prefs.error || pantry.error || receipts.error || lines.error) {
    return NextResponse.json({ error: "Could not build the export." }, { status: 500 });
  }
  const body = {
    exported_at: new Date().toISOString(),
    account: { id: user.id, email: user.email, created_at: user.created_at },
    user_prefs: prefs.data,
    pantry_items: pantry.data,
    receipts: receipts.data,
    receipt_lines: lines.data,
    note: "Receipt images are deleted within 24 hours of upload, so none are listed here.",
  };
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="kitchen-guide-export.json"',
      "cache-control": "no-store",
    },
  });
}
