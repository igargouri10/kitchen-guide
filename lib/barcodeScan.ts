/**
 * Camera barcode scanning in the browser. Uses the native BarcodeDetector when the browser has it,
 * else zxing (loaded only then, so it never weighs on the page). The camera starts only when
 * startScan is called, and the returned stop() releases it.
 */

// UPC-E is left out: its 8 digits are a compressed UPC-A and fail the GTIN-8 checksum.
const FORMATS = ["ean_13", "ean_8", "upc_a"];

interface DetectorLike {
  detect(source: CanvasImageSource): Promise<Array<{ rawValue: string }>>;
}
type DetectorCtor = (new (opts: { formats: string[] }) => DetectorLike) & { getSupportedFormats?: () => Promise<string[]> };

export class CameraError extends Error {
  constructor(public kind: "denied" | "unavailable", message: string) { super(message); }
}

function mapError(e: unknown): CameraError {
  const name = (e as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return new CameraError("denied", "Camera access was blocked.");
  return new CameraError("unavailable", "No camera could be opened.");
}

export async function startScan(video: HTMLVideoElement, onCode: (code: string) => void): Promise<() => void> {
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraError("unavailable", "This browser can't open a camera.");

  const Detector = (globalThis as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (Detector) {
    const supported = (await Detector.getSupportedFormats?.().catch(() => FORMATS)) ?? FORMATS;
    const formats = FORMATS.filter((f) => supported.includes(f));
    if (formats.length > 0) return nativeScan(Detector, formats, video, onCode);
  }
  return zxingScan(video, onCode);
}

async function nativeScan(Detector: DetectorCtor, formats: string[], video: HTMLVideoElement, onCode: (c: string) => void) {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
  } catch (e) { throw mapError(e); }
  const detector = new Detector({ formats });
  video.srcObject = stream;
  video.setAttribute("playsinline", "true");
  await video.play().catch(() => undefined);

  let stopped = false;
  let busy = false;
  const timer = window.setInterval(async () => {
    if (stopped || busy || video.readyState < 2) return;
    busy = true;
    try {
      const found = await detector.detect(video);
      if (!stopped && found[0]?.rawValue) onCode(found[0].rawValue);
    } catch { /* a bad frame: try the next one */ }
    busy = false;
  }, 250);

  return () => {
    stopped = true;
    window.clearInterval(timer);
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };
}

async function zxingScan(video: HTMLVideoElement, onCode: (c: string) => void) {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
    import("@zxing/browser"),
    import("@zxing/library"),
  ]);
  const hints = new Map<number, unknown>([
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A]],
  ]);
  const reader = new BrowserMultiFormatReader(hints as never, { delayBetweenScanAttempts: 250 });
  let stopped = false;
  let controls: { stop(): void } | null = null;
  try {
    controls = await reader.decodeFromConstraints(
      { video: { facingMode: { ideal: "environment" } }, audio: false },
      video,
      (result) => { if (!stopped && result) onCode(result.getText()); },
    );
  } catch (e) { throw mapError(e); }
  // stop() may be called while the camera was still opening.
  if (stopped) controls.stop();
  return () => {
    stopped = true;
    controls?.stop();
    const s = video.srcObject;
    if (s instanceof MediaStream) s.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };
}
