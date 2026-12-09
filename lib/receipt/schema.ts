import { z } from "zod";

function isRealDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export const receiptLineSchema = z
  .object({
    raw_text: z.string().trim().min(1).max(200),
    qty: z.number().positive().max(1000),
    unit_price: z.number().positive().max(10_000),
    total: z.number().positive().max(100_000),
  })
  .strict();

/** What the model must return. Unknown keys are rejected: nothing extra gets through. */
export const parsedReceiptSchema = z
  .object({
    store_name: z.string().trim().min(1).max(120),
    store_address: z.string().trim().max(200).nullish(),
    date: z.string().refine(isRealDate, "date must be a real YYYY-MM-DD date"),
    lines: z.array(receiptLineSchema).min(1).max(100),
  })
  .strict();

export type ParsedReceipt = z.infer<typeof parsedReceiptSchema>;

/** JSON text from the model -> validated receipt, or null. The raw text is never shown to users. */
export function parseReceiptJson(text: string): ParsedReceipt | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const res = parsedReceiptSchema.safeParse(raw);
  return res.success ? res.data : null;
}

/** Same JSON Schema, in the subset Gemini's responseSchema accepts. */
export const GEMINI_RECEIPT_SCHEMA = {
  type: "OBJECT",
  properties: {
    store_name: { type: "STRING" },
    store_address: { type: "STRING", nullable: true },
    date: { type: "STRING", description: "Purchase date as YYYY-MM-DD" },
    lines: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          raw_text: { type: "STRING" },
          qty: { type: "NUMBER" },
          unit_price: { type: "NUMBER" },
          total: { type: "NUMBER" },
        },
        required: ["raw_text", "qty", "unit_price", "total"],
      },
    },
  },
  required: ["store_name", "date", "lines"],
} as const;

/** Body of POST /api/receipts/[id]/confirm: what the user confirmed or edited on screen. */
export const confirmBodySchema = z
  .object({
    storeName: z.string().trim().min(1).max(80),
    city: z.string().trim().max(80).default(""),
    state: z.string().regex(/^[A-Z]{2}$/, "two-letter state"),
    date: z.string().refine(isRealDate, "date must be a real YYYY-MM-DD date"),
    lines: z
      .array(
        z
          .object({
            rawText: z.string().trim().min(1).max(200),
            qty: z.number().positive().max(1000),
            unitPrice: z.number().positive().max(10_000),
            total: z.number().positive().max(100_000),
            productId: z.string().uuid().nullable(),
            confidence: z.number().min(0).max(1).default(0.5),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict();

export type ConfirmBody = z.infer<typeof confirmBodySchema>;

/** The LLM product guess: indexes into the unmatched list, product ids from the candidates. */
export const guessSchema = z
  .object({
    guesses: z
      .array(z.object({ index: z.number().int().min(0).max(199), product_id: z.string().uuid().nullable() }).strict())
      .max(200),
  })
  .strict();

export const GEMINI_GUESS_SCHEMA = {
  type: "OBJECT",
  properties: {
    guesses: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { index: { type: "INTEGER" }, product_id: { type: "STRING", nullable: true } },
        required: ["index", "product_id"],
      },
    },
  },
  required: ["guesses"],
} as const;
