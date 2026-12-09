import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/rateLimit";
import { adminDb, currentUser } from "@/lib/supabaseServer";
import { confirmBodySchema } from "@/lib/receipt/schema";
import { chainFromStoreName } from "@/lib/receipt/store";

export const runtime = "nodejs";

const KNOWN_ERRORS: Record<string, [number, string]> = {
  receipt_not_pending: [409, "This receipt was already saved or no longer exists."],
  date_out_of_range: [400, "The purchase date must be within the last 90 days."],
  state_required: [400, "Enter the store's two-letter state, like OH."],
  store_required: [400, "Enter the store name."],
  no_matched_lines: [400, "Match at least one line to a product before saving."],
  lines_out_of_range: [400, "A receipt needs between 1 and 100 lines."],
};

/**
 * POST /api/receipts/:id/confirm — the user's confirmed (and possibly edited) lines.
 * The user id comes from the verified session. Prices are saved only here, in one database
 * transaction (app.confirm_receipt); the crowd-trust rules in dbt decide whether they count.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await currentUser();
  const admin = adminDb();
  if (!session || !admin) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const rl = rateLimit(`receipt-confirm:${session.user.id}`, 20, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429, headers: { "Retry-After": String(rl.retryAfter) } });

  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const body = confirmBodySchema.safeParse(json);
  if (!body.success) return NextResponse.json({ error: "Please check the highlighted fields." }, { status: 400 });
  const b = body.data;

  const { data, error } = await admin.rpc("confirm_receipt", {
    p_user: session.user.id,
    p_receipt: id,
    p_chain: chainFromStoreName(b.storeName),
    p_banner: b.storeName,
    p_city: b.city,
    p_state: b.state,
    p_date: b.date,
    p_lines: b.lines.map((l) => ({
      raw_text: l.rawText, product_id: l.productId, qty: l.qty, unit_price: l.unitPrice, total: l.total, confidence: l.confidence,
    })),
  });
  if (error) {
    const known = KNOWN_ERRORS[error.message];
    if (known) return NextResponse.json({ error: known[1] }, { status: known[0] });
    if (error.code === "23503") return NextResponse.json({ error: "One of the chosen products does not exist." }, { status: 400 });
    if (error.code === "23514") return NextResponse.json({ error: "A price or quantity is out of range." }, { status: 400 });
    return NextResponse.json({ error: "Could not save the receipt." }, { status: 500 });
  }

  // Data minimisation: the image is not needed after confirming. The hourly job is the backstop.
  const row = await session.db.from("receipts").select("image_path").eq("id", id).maybeSingle();
  if (row.data?.image_path) {
    await admin.storage.from("receipts").remove([row.data.image_path]);
    await admin.rpc("mark_receipt_images_deleted", { p_ids: [id] });
  }
  return NextResponse.json({ ok: true, saved: data });
}
