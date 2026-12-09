import { NextResponse } from "next/server";
import { bearerToken, secretMatches } from "@/lib/cronAuth";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { adminDb } from "@/lib/supabaseServer";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/cron/receipt-cleanup — called hourly by GitHub Actions with
 * "Authorization: Bearer $CRON_SECRET" (compared in constant time). Deletes receipt images older
 * than 12 hours from the private bucket and discards receipts left unconfirmed for 24 hours.
 */
export async function POST(req: Request) {
  const rl = rateLimit(`cron:${clientIp(req)}`, 30, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const expected = process.env.CRON_SECRET;
  if (!expected) return NextResponse.json({ error: "Not configured." }, { status: 503 });
  if (!secretMatches(bearerToken(req.headers.get("authorization")), expected)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const admin = adminDb();
  if (!admin) return NextResponse.json({ error: "Not configured." }, { status: 503 });

  const list = await admin.rpc("expired_receipt_images", { p_limit: 200 });
  if (list.error) return NextResponse.json({ error: "List failed." }, { status: 500 });
  const items = (list.data ?? []) as Array<{ id: string; image_path: string }>;
  let deleted = 0;
  if (items.length > 0) {
    const rm = await admin.storage.from("receipts").remove(items.map((i) => i.image_path));
    if (rm.error) return NextResponse.json({ error: "Storage delete failed." }, { status: 500 });
    const marked = await admin.rpc("mark_receipt_images_deleted", { p_ids: items.map((i) => i.id) });
    deleted = Number(marked.data ?? 0);
  }
  const purged = await admin.rpc("purge_stale_pending_receipts");
  return NextResponse.json({ imagesDeleted: deleted, pendingPurged: Number(purged.data ?? 0) });
}
