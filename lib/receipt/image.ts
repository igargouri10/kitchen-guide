import { createHash } from "node:crypto";
import sharp from "sharp";

export type NormalizedImage = { jpeg: Buffer; sha256: string };

/**
 * Re-encode to JPEG: applies the EXIF rotation, then drops all metadata (location, device, time),
 * caps the long side at 2000 px, and hashes the result so duplicates are caught after normalising.
 */
export async function normalizeReceiptImage(input: Buffer): Promise<NormalizedImage> {
  const jpeg = await sharp(input, { limitInputPixels: 60_000_000, failOn: "error" })
    .rotate()
    .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer(); // sharp writes no metadata unless asked to
  return { jpeg, sha256: createHash("sha256").update(jpeg).digest("hex") };
}
