"use client";

import { useEffect, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { DateInput } from "@astryxdesign/core/DateInput";
import { FileInput } from "@astryxdesign/core/FileInput";
import { Link } from "@astryxdesign/core/Link";
import { Table, pixel } from "@astryxdesign/core/Table";
import { Heading, Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { browserDb } from "@/lib/supabaseBrowser";
import { useUser } from "@/lib/useUser";
import { GEMINI_CONSENT_TEXT } from "@/lib/receipt/consent";
import { MAX_UPLOAD_BYTES } from "@/lib/receipt/fileType";
import type { Suggestion } from "@/lib/receipt/match";

type UploadResponse = {
  receiptId: string;
  store: { name: string; address: string | null };
  date: string;
  lines: Array<{ rawText: string; qty: number; unitPrice: number; total: number; suggestion: Suggestion }>;
};
type Line = {
  key: number;
  rawText: string;
  include: boolean;
  qty: string;
  unitPrice: string;
  total: number;
  edited: boolean;
  productId: string | null;
  productName: string | null;
  method: Suggestion["method"] | "manual";
  confidence: number;
};
type Found = { product_id: string; name: string; size: string | null };

const METHOD_TEXT: Record<Line["method"], string> = {
  alias: "matched from a past receipt",
  fuzzy: "closest name",
  llm: "AI guess: please check",
  manual: "chosen by you",
  none: "no match yet",
};
const money = (n: number) => Math.round(n * 100) / 100;

async function errorOf(res: Response, fallback: string) {
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  return body.error ?? fallback;
}

export default function ReceiptsTool() {
  const user = useUser();
  const [consent, setConsent] = useState(false); // starts unticked, never pre-ticked
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [storeName, setStoreName] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [date, setDate] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [picking, setPicking] = useState<number | null>(null);
  const [done, setDone] = useState<number | null>(null);

  if (user === undefined) return <Text role="status">Loading…</Text>;
  if (user === null) {
    return (
      <VStack gap={3}>
        <Text as="p">Sign in with your email to upload receipts. There is no password.</Text>
        <HStack gap={3}><Button label="Sign in" href="/signin" variant="primary" /></HStack>
      </VStack>
    );
  }

  function reset() {
    setReceiptId(null); setLines([]); setFile(null); setConsent(false); setPicking(null); setError(null); setDone(null);
  }

  async function upload() {
    setError(null);
    if (!consent) return setError("Tick the box to confirm you are happy for Google Gemini to process the image.");
    if (!file) return setError("Choose a photo of your receipt.");
    const form = new FormData();
    form.set("file", file);
    form.set("consent", "yes");
    const res = await fetch("/api/receipts", { method: "POST", body: form });
    if (!res.ok) return setError(await errorOf(res, "We couldn't read that receipt."));
    const r = (await res.json()) as UploadResponse;
    setReceiptId(r.receiptId);
    setStoreName(r.store.name);
    setCity(guessCity(r.store.address));
    setState(guessState(r.store.address));
    setDate(r.date);
    setLines(r.lines.map((l, i) => ({
      key: i, rawText: l.rawText, include: l.suggestion.productId !== null,
      qty: String(l.qty), unitPrice: String(l.unitPrice), total: l.total, edited: false,
      productId: l.suggestion.productId, productName: l.suggestion.productName,
      method: l.suggestion.method, confidence: l.suggestion.confidence,
    })));
  }

  const patch = (key: number, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));

  async function save() {
    setError(null);
    const chosen = lines.filter((l) => l.include);
    if (chosen.length === 0) return setError("Tick at least one line to save.");
    const out = [];
    for (const l of chosen) {
      const qty = Number(l.qty);
      const unitPrice = Number(l.unitPrice);
      if (!(qty > 0) || !(unitPrice > 0)) return setError(`Check the quantity and price for “${l.rawText}”.`);
      if (!l.productId) return setError(`Choose a product for “${l.rawText}”, or untick the line.`);
      out.push({
        rawText: l.rawText, qty, unitPrice, total: l.edited ? money(qty * unitPrice) : l.total,
        productId: l.productId, confidence: l.method === "manual" ? 1 : l.confidence,
      });
    }
    const res = await fetch(`/api/receipts/${receiptId}/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ storeName: storeName.trim(), city: city.trim(), state, date, lines: out }),
    });
    if (!res.ok) return setError(await errorOf(res, "Could not save the receipt."));
    setDone(out.length);
    setReceiptId(null);
    setLines([]);
  }

  async function discard() {
    if (receiptId) await fetch(`/api/receipts/${receiptId}`, { method: "DELETE" });
    reset();
  }

  if (done !== null) {
    return (
      <VStack gap={4}>
        <Banner status="success" title={`Saved ${done} line${done === 1 ? "" : "s"}`} collapsible={false}
          description="A price joins the shared data once another shopper or Kroger's own price agrees with it. The photo has been deleted." />
        <HStack gap={3}><Button label="Add another receipt" variant="primary" onClick={reset} /></HStack>
      </VStack>
    );
  }

  const pickLine = lines.find((l) => l.key === picking) ?? null;

  return (
    <VStack gap={6}>
      {error && <Banner status="error" title={error} collapsible={false} />}

      {receiptId === null ? (
        <VStack gap={4}>
          <FileInput label="Receipt photo" value={file} onChange={(f) => setFile(Array.isArray(f) ? f[0] ?? null : f)}
            accept="image/jpeg,image/png,image/webp" maxSize={MAX_UPLOAD_BYTES}
            description="JPEG, PNG or WebP, up to 10 MB. A flat, well-lit photo works best." />
          <CheckboxInput label={GEMINI_CONSENT_TEXT} value={consent} onChange={setConsent} />
          <HStack gap={3}>
            <Button label="Read my receipt" variant="primary" isDisabled={!consent || !file} clickAction={upload} />
          </HStack>
          <Text type="supporting" color="secondary">
            We re-save the photo without its location and camera details and delete it within 24 hours.
            See the <Link href="/privacy">privacy notice</Link>.
          </Text>
        </VStack>
      ) : (
        <VStack gap={6}>
          <Text as="p">Check what we read. Fix anything that is wrong, and untick lines you don&apos;t want to save.</Text>
          <HStack gap={4} wrap="wrap" vAlign="end">
            <TextInput label="Store" value={storeName} onChange={setStoreName} isRequired width={260} />
            <TextInput label="City" value={city} onChange={setCity} width={200} />
            <TextInput label="State" description="Two letters, like OH" value={state}
              onChange={(v) => setState(v.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2))} isRequired width={110} />
            <DateInput label="Purchase date" value={date as never} onChange={(v) => setDate(v ?? "")} isRequired
              description="Within the last 90 days" />
          </HStack>
          <Table
            data={lines}
            idKey="key"
            density="compact"
            columns={[
              { key: "include", header: "Save", width: pixel(90),
                renderCell: (l: Line) => <CheckboxInput label={`Save ${l.rawText}`} isLabelHidden value={l.include}
                  onChange={(v) => patch(l.key, { include: v })} /> },
              { key: "rawText", header: "On the receipt" },
              { key: "qty", header: "Qty", width: pixel(90),
                renderCell: (l: Line) => <TextInput label={`Quantity for ${l.rawText}`} isLabelHidden inputMode="decimal"
                  value={l.qty} onChange={(v) => patch(l.key, { qty: v, edited: true })} /> },
              { key: "unitPrice", header: "Unit price ($)", width: pixel(130),
                renderCell: (l: Line) => <TextInput label={`Unit price for ${l.rawText}`} isLabelHidden inputMode="decimal"
                  value={l.unitPrice} onChange={(v) => patch(l.key, { unitPrice: v, edited: true })} /> },
              { key: "product", header: "Product",
                renderCell: (l: Line) => (
                  <VStack gap={1}>
                    <Text>{l.productName ?? "No product chosen"}</Text>
                    <Text type="supporting" color="secondary">{METHOD_TEXT[l.method]}</Text>
                    <HStack gap={2}>
                      <Button size="sm" variant="secondary" label={`Change product for ${l.rawText}`}
                        onClick={() => setPicking(l.key)}>Change</Button>
                    </HStack>
                  </VStack>
                ) },
            ]}
          />
          {pickLine && (
            <ProductPicker
              title={`Choose a product for “${pickLine.rawText}”`}
              onPick={(p) => { patch(pickLine.key, { productId: p.product_id, productName: p.name, method: "manual", include: true }); setPicking(null); }}
              onCancel={() => setPicking(null)}
            />
          )}
          <HStack gap={3}>
            <Button label="Save confirmed lines" variant="primary" clickAction={save} />
            <Button label="Discard this receipt" variant="ghost" clickAction={discard} />
          </HStack>
        </VStack>
      )}
    </VStack>
  );
}

function ProductPicker(props: { title: string; onPick: (p: Found) => void; onCancel: () => void }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ q: string; items: Found[] }>({ q: "", items: [] });
  const term = q.trim();
  useEffect(() => {
    const db = browserDb();
    if (!db || term.length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      const { data } = await db.rpc("product_search", { p_query: term, p_limit: 8 });
      if (live) setRes({ q: term, items: Array.isArray(data) ? (data as Found[]) : [] });
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [term]);
  const found = res.q === term ? res.items : [];
  return (
    <Card>
      <VStack gap={3}>
        <Heading level={3}>{props.title}</Heading>
        <TextInput label="Search products" type="search" value={q} onChange={setQ} hasAutoFocus autoComplete="off" />
        <VStack gap={1}>
          {found.map((p) => (
            <HStack key={p.product_id}>
              <Button variant="ghost" label={p.size ? `${p.name} (${p.size})` : p.name} onClick={() => props.onPick(p)} />
            </HStack>
          ))}
          {q.trim().length >= 2 && found.length === 0 && <Text role="status" color="secondary">No products found.</Text>}
        </VStack>
        <HStack gap={3}><Button label="Cancel" variant="ghost" onClick={props.onCancel} /></HStack>
      </VStack>
    </Card>
  );
}

/** "123 Main St, Columbus, OH 43215" -> "Columbus" / "OH". Best effort: the user edits both. */
function guessState(address: string | null): string {
  return /,\s*([A-Z]{2})\s*(\d{5})?\s*$/.exec(address ?? "")?.[1] ?? "";
}
function guessCity(address: string | null): string {
  return /,\s*([^,]+),\s*[A-Z]{2}\s*(\d{5})?\s*$/.exec(address ?? "")?.[1]?.trim() ?? "";
}
