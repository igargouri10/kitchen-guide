export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export type ImageKind = "jpeg" | "png" | "webp";

/** Real file type from the first bytes. The file name and the browser's MIME type are ignored. */
export function sniffImageType(b: Uint8Array): ImageKind | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 8 && png.every((v, i) => b[i] === v)) return "png";
  // RIFF....WEBP
  if (
    b.length >= 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  ) return "webp";
  return null;
}

export type UploadCheck =
  | { ok: true; kind: ImageKind }
  | { ok: false; reason: "empty" | "too_large" | "unsupported_type"; message: string };

export function checkUpload(bytes: Uint8Array): UploadCheck {
  if (bytes.length === 0) return { ok: false, reason: "empty", message: "That file is empty." };
  if (bytes.length > MAX_UPLOAD_BYTES) {
    return { ok: false, reason: "too_large", message: "That photo is larger than 10 MB. Try a smaller one." };
  }
  const kind = sniffImageType(bytes);
  if (!kind) {
    return { ok: false, reason: "unsupported_type", message: "Please upload a JPEG, PNG or WebP photo." };
  }
  return { ok: true, kind };
}
