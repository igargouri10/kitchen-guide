import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { normalizeReceiptImage } from "./image";

async function sample(width: number, height: number, withExif: boolean, orientation?: number) {
  let img = sharp({ create: { width, height, channels: 3, background: { r: 200, g: 30, b: 30 } } });
  if (withExif) {
    img = img.withExif({ IFD0: { Copyright: "secret-owner", Make: "SecretPhone" } });
  }
  if (orientation) img = img.withMetadata({ orientation });
  return img.jpeg().toBuffer();
}

describe("normalizeReceiptImage", () => {
  it("re-encodes to JPEG and strips EXIF", async () => {
    const input = await sample(400, 300, true);
    expect((await sharp(input).metadata()).exif).toBeDefined(); // sanity: the input has EXIF
    const { jpeg } = await normalizeReceiptImage(input);
    const meta = await sharp(jpeg).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.exif).toBeUndefined();
    expect(jpeg.includes(Buffer.from("secret-owner"))).toBe(false);
    expect(jpeg.includes(Buffer.from("SecretPhone"))).toBe(false);
  });
  it("converts PNG input to JPEG", async () => {
    const png = await sharp({ create: { width: 50, height: 50, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0.5 } } }).png().toBuffer();
    const { jpeg } = await normalizeReceiptImage(png);
    expect((await sharp(jpeg).metadata()).format).toBe("jpeg");
  });
  it("applies the EXIF rotation before dropping it", async () => {
    const input = await sample(400, 100, false, 6); // orientation 6 = rotate 90 degrees
    const { jpeg } = await normalizeReceiptImage(input);
    const meta = await sharp(jpeg).metadata();
    expect(meta.width).toBe(100);
    expect(meta.height).toBe(400);
    expect(meta.orientation).toBeUndefined();
  });
  it("shrinks very large images to 2000 px on the long side", async () => {
    const input = await sample(4000, 1000, false);
    const meta = await sharp((await normalizeReceiptImage(input)).jpeg).metadata();
    expect(meta.width).toBe(2000);
  });
  it("hashes the normalised bytes: same photo, different metadata, same hash", async () => {
    const a = await normalizeReceiptImage(await sample(300, 200, true));
    const b = await normalizeReceiptImage(await sample(300, 200, false));
    expect(a.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(a.sha256).toBe(b.sha256);
  });
  it("throws on bytes that are not an image", async () => {
    await expect(normalizeReceiptImage(Buffer.from("definitely not an image"))).rejects.toThrow();
  });
});
