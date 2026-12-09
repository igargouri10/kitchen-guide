import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { adminDb, currentUser } from "@/lib/supabaseServer";
import { hasGeminiConsent } from "@/lib/receipt/consent";
import { MAX_UPLOAD_BYTES, checkUpload } from "@/lib/receipt/fileType";
import { normalizeReceiptImage } from "@/lib/receipt/image";
import { guessProducts, parseReceiptImage } from "@/lib/receipt/gemini";
import { MAX_RECEIPTS_PER_USER_PER_DAY, geminiDailyCap, startOfUtcDay } from "@/lib/receipt/limits";
import { applyGuesses, linesNeedingGuess, suggestionFromDb, type DbMatch } from "@/lib/receipt/match";

export const runtime = "nodejs";
export const maxDuration = 60;

// Server log only (no user data): which step failed and the database/storage error text.
const logFail = (step: string, e: { message?: string; code?: string } | null) =>
  console.error(`receipts:${step}`, e?.code ?? "", e?.message ?? "");

const err = (status: number, error: string, headers?: Record<string, string>) =>
  NextResponse.json({ error }, { status, headers });

/**
 * POST /api/receipts (multipart: file, consent=yes). Signed-in users only.
 * Check type and size -> re-encode (strips EXIF) -> reject duplicates and the daily limit ->
 * Gemini parse (kill-switch counter first) -> private bucket -> pending receipt -> product suggestions.
 * Nothing is priced yet: prices exist only after the user confirms.
 */
export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return err(401, "Sign in to upload a receipt.");
  const admin = adminDb();
  const apiKey = process.env.GEMINI_API_KEY;
  if (!admin || !apiKey) return err(503, "Receipt reading is not available right now.");
  const { user, db } = session;

  const rl = rateLimit(`receipt:${user.id}`, 6, 60_000);
  if (!rl.ok) return err(429, "Slow down a little and try again in a minute.", { "Retry-After": String(rl.retryAfter) });
  const rlIp = rateLimit(`receipt-ip:${clientIp(req)}`, 20, 60_000);
  if (!rlIp.ok) return err(429, "Too many uploads from this network. Try again in a minute.", { "Retry-After": String(rlIp.retryAfter) });

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES + 512 * 1024) return err(413, "That photo is larger than 10 MB. Try a smaller one.");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return err(400, "The upload could not be read.");
  }

  // Consent gate: no tick, no processing.
  if (!hasGeminiConsent(form.get("consent"))) {
    return err(400, "Please tick the box to confirm you are happy for Google Gemini to process the image.");
  }

  const file = form.get("file");
  if (!(file instanceof File)) return err(400, "Choose a photo of your receipt.");
  if (file.size > MAX_UPLOAD_BYTES) return err(413, "That photo is larger than 10 MB. Try a smaller one.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const check = checkUpload(bytes);
  if (!check.ok) return err(check.reason === "too_large" ? 413 : 400, check.message);

  let image;
  try {
    image = await normalizeReceiptImage(bytes);
  } catch {
    return err(400, "That image could not be read. Try another photo.");
  }

  // Duplicate image (any user) and the per-user daily limit, before spending a Gemini call.
  const dup = await admin.from("receipts").select("id").eq("image_sha256", image.sha256).limit(1);
  if (dup.error) { logFail("dup-check", dup.error); return err(500, "Something went wrong. Please try again."); }
  if (dup.data.length > 0) return err(409, "This receipt photo has already been uploaded.");

  const today = await db
    .from("receipts")
    .select("id", { count: "exact", head: true })
    .gte("created_at", startOfUtcDay());
  if (today.error) { logFail("daily-count", today.error); return err(500, "Something went wrong. Please try again."); }
  if ((today.count ?? 0) >= MAX_RECEIPTS_PER_USER_PER_DAY) {
    return err(429, `You can upload up to ${MAX_RECEIPTS_PER_USER_PER_DAY} receipts a day. Try again tomorrow.`);
  }

  const cap = geminiDailyCap();
  const consume = () => admin.rpc("try_consume_api_call", { provider: "gemini", daily_cap: cap });
  const first = await consume();
  if (first.error) { logFail("kill-switch", first.error); return err(500, "Something went wrong. Please try again."); }
  if (first.data !== true) return err(503, "Receipt reading is paused for today. Please try again tomorrow.");

  const model = process.env.GEMINI_MODEL || undefined;
  const parsed = await parseReceiptImage(image.jpeg, { apiKey, model });
  if (!parsed.ok) {
    return err(parsed.reason === "invalid" ? 422 : 502, "We couldn't read that receipt. Try a clearer, flatter photo.");
  }
  const receipt = parsed.data;
  if (receipt.lines.length === 1 && receipt.lines[0].raw_text.toUpperCase() === "NOT A RECEIPT") {
    return err(422, "That doesn't look like a grocery receipt.");
  }

  const receiptId = crypto.randomUUID();
  const path = `${user.id}/${receiptId}.jpg`;
  const up = await admin.storage.from("receipts").upload(path, image.jpeg, { contentType: "image/jpeg", upsert: false });
  if (up.error) { logFail("storage-upload", up.error); return err(500, "Something went wrong saving the photo. Please try again."); }

  const ins = await admin.from("receipts").insert({
    id: receiptId,
    user_id: user.id,
    image_sha256: image.sha256,
    status: "pending",
    image_path: path,
    gemini_consent_at: new Date().toISOString(),
    store_name: receipt.store_name.slice(0, 120),
    store_address: receipt.store_address?.slice(0, 200) ?? null,
    parsed: receipt,
  });
  if (ins.error) {
    logFail("insert", ins.error);
    await admin.storage.from("receipts").remove([path]);
    if (ins.error.code === "23505") return err(409, "This receipt photo has already been uploaded.");
    return err(500, "Something went wrong. Please try again.");
  }

  // Line -> product: alias, then trigram (both in the database), then an LLM guess among candidates.
  const m = await admin.rpc("match_receipt_lines", { p_texts: receipt.lines.map((l) => l.raw_text) });
  const matches: Array<DbMatch | undefined> = Array.isArray(m.data) ? (m.data as DbMatch[]) : [];
  let suggestions = receipt.lines.map((_, i) => suggestionFromDb(matches[i]));
  const needing = linesNeedingGuess(matches);
  if (needing.length > 0) {
    const second = await consume();
    if (second.data === true) {
      const g = await guessProducts(
        needing.map((lineIndex, k) => ({
          index: k,
          text: receipt.lines[lineIndex].raw_text,
          candidates: matches[lineIndex]?.candidates ?? [],
        })),
        { apiKey, model },
      );
      if (g.ok) suggestions = applyGuesses(suggestions, matches, needing, g.data);
    }
  }

  return NextResponse.json({
    receiptId,
    store: { name: receipt.store_name, address: receipt.store_address ?? null },
    date: receipt.date,
    lines: receipt.lines.map((l, i) => ({
      rawText: l.raw_text,
      qty: l.qty,
      unitPrice: l.unit_price,
      total: l.total,
      suggestion: suggestions[i],
    })),
  });
}
