"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Link } from "@astryxdesign/core/Link";
import { Selector } from "@astryxdesign/core/Selector";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import CountField from "@/components/CountField";
import { validateBarcode } from "@/lib/barcode";
import { CameraError, startScan } from "@/lib/barcodeScan";
import { matchIngredient } from "@/lib/ingredientMatch";
import { QTY_MAX } from "@/lib/pantryQty";

interface Product {
  source: "off" | "usda";
  name: string;
  brand: string | null;
  quantity: string | null;
  imageUrl: string | null;
}
type Step = "scan" | "looking" | "confirm";

/**
 * "Scan barcode": camera (opens only on click) or typed UPC/EAN → product lookup → the user
 * confirms or edits the ingredient and quantity before anything reaches the pantry.
 */
export default function BarcodeScanner({ ingredients, onAdd }: {
  ingredients: string[];
  onAdd: (ingredient: string, quantity: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("scan");
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraMsg, setCameraMsg] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [product, setProduct] = useState<Product | null>(null);
  const [ingredient, setIngredient] = useState<string | null>(null);
  const [suggested, setSuggested] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lookupId = useRef(0);

  const options = useMemo(() => [...ingredients].sort((a, b) => a.localeCompare(b)).map((n) => ({ value: n, label: n })), [ingredients]);

  const lookup = useCallback(async (raw: string) => {
    const check = validateBarcode(raw);
    if (!check.ok) { setTypedError(check.reason); return; }
    const id = ++lookupId.current;
    setTypedError(null); setCameraOn(false); setCode(check.code); setStep("looking");
    let found: Product | null = null;
    let msg: string | null = null;
    try {
      const res = await fetch(`/api/barcode/${check.code}`);
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.found) found = body.product as Product;
      else if (res.ok) msg = "We don't know this barcode yet. Pick the ingredient yourself.";
      else msg = typeof body.error === "string" ? body.error : "The lookup failed. Pick the ingredient yourself.";
    } catch {
      msg = "The lookup failed. Check your connection, or pick the ingredient yourself.";
    }
    if (id !== lookupId.current) return; // the dialog was closed or restarted meanwhile
    const match = found ? matchIngredient(found.name, ingredients, found.brand ?? undefined) : null;
    setProduct(found); setNotice(msg); setSuggested(match?.name ?? null); setIngredient(match?.name ?? null);
    setQty(1); setStep("confirm");
  }, [ingredients]);

  // The camera runs only while the dialog is on the scan step and the user asked for it.
  useEffect(() => {
    if (!open || step !== "scan" || !cameraOn) return;
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    let stop: (() => void) | undefined;
    setCameraMsg(null);
    startScan(video, (c) => { if (!cancelled && validateBarcode(c).ok) void lookup(c); })
      .then((s) => { if (cancelled) s(); else stop = s; })
      .catch((e) => {
        if (cancelled) return;
        setCameraOn(false);
        setCameraMsg(e instanceof CameraError && e.kind === "denied"
          ? "Camera access is blocked. Allow it in your browser settings, or type the number below."
          : "The camera couldn't be opened. Type the number below instead.");
      });
    return () => { cancelled = true; stop?.(); };
  }, [open, step, cameraOn, lookup]);

  const openDialog = () => {
    setStep("scan"); setTyped(""); setTypedError(null); setCameraMsg(null); setNotice(null); setProduct(null);
    setOpen(true); setCameraOn(true); // the click that opens the dialog is the one that starts the camera
  };
  const onOpenChange = (o: boolean) => {
    setOpen(o);
    if (!o) { lookupId.current++; setCameraOn(false); }
  };
  const again = () => { setStep("scan"); setTyped(""); setNotice(null); setCameraOn(true); };

  return (
    <>
      <Button label="Scan barcode" variant="secondary" size="sm" onClick={openDialog} />
      <Dialog isOpen={open} onOpenChange={onOpenChange} purpose="form" width={440}>
        <DialogHeader title="Scan a barcode" onOpenChange={onOpenChange} />
        <VStack gap={4} padding={4}>
          {step === "scan" && (
            <>
              {cameraOn ? (
                <VStack gap={2}>
                  <video ref={videoRef} muted playsInline aria-label="Camera view: point it at the barcode"
                    style={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: "var(--radius-md)", background: "var(--color-bg-muted)" }}>
                    <track kind="captions" />
                  </video>
                  <Text type="supporting" color="secondary" role="status">Point the camera at the barcode.</Text>
                  <Button label="Stop camera" variant="secondary" size="sm" onClick={() => setCameraOn(false)} />
                </VStack>
              ) : (
                <VStack gap={2}>
                  {cameraMsg && <Banner status="warning" title="No camera" description={cameraMsg} collapsible={false} />}
                  <Button label="Use camera" variant="secondary" onClick={() => setCameraOn(true)} />
                </VStack>
              )}
              <VStack gap={2}>
                <TextInput
                  label="Or type the barcode number"
                  description="8 to 13 digits, under the bars. Spaces are fine."
                  value={typed}
                  onChange={(v) => { setTyped(v); setTypedError(null); }}
                  onEnter={() => void lookup(typed)}
                  inputMode="numeric"
                  autoComplete="off"
                  status={typedError ? { type: "error", message: typedError } : undefined}
                />
                <HStack gap={2}>
                  <Button label="Look up" onClick={() => void lookup(typed)} isDisabled={typed.trim() === ""} />
                </HStack>
              </VStack>
            </>
          )}

          {step === "looking" && <Text role="status">Looking up {code}…</Text>}

          {step === "confirm" && (
            <>
              {notice && <Banner status="info" title={notice} collapsible={false} />}
              {product && (
                <HStack gap={3} vAlign="center">
                  {product.imageUrl && <Thumbnail src={product.imageUrl} alt={`Photo of ${product.name}`} />}
                  <VStack gap={1}>
                    <Text weight="semibold">{product.name}</Text>
                    <Text type="supporting" color="secondary">
                      {[product.brand, product.quantity].filter(Boolean).join(" · ") || `Barcode ${code}`}
                    </Text>
                  </VStack>
                </HStack>
              )}
              <Selector
                label="Which ingredient is this?"
                description={suggested ? "We guessed this from the product name. Change it if it's wrong." : "Search the list and pick one."}
                options={options}
                value={ingredient ?? undefined}
                onChange={(v) => setIngredient(v)}
                hasSearch
                placeholder="Pick an ingredient"
                width="100%"
              />
              <CountField label="How many packages" value={qty} onChange={setQty} min={1} max={QTY_MAX} />
              <HStack gap={2} wrap="wrap">
                <Button label="Add to pantry" isDisabled={!ingredient}
                  onClick={() => { if (ingredient) { onAdd(ingredient, qty); onOpenChange(false); } }} />
                <Button label="Scan another" variant="secondary" onClick={again} />
              </HStack>
              {product?.source === "off" && (
                <Text type="supporting" color="secondary">
                  Data from <Link href="https://world.openfoodfacts.org" target="_blank" rel="noopener noreferrer">Open Food Facts</Link>{" "}
                  (<Link href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">ODbL</Link>)
                </Text>
              )}
              {product?.source === "usda" && (
                <Text type="supporting" color="secondary">Data from USDA FoodData Central (public domain).</Text>
              )}
            </>
          )}
        </VStack>
      </Dialog>
    </>
  );
}
