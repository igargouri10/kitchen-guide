import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, checkUpload, sniffImageType } from "./fileType";

const bytes = (...v: number[]) => Uint8Array.from(v);
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 16];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0];
const WEBP = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50];

describe("sniffImageType (magic bytes)", () => {
  it("recognises JPEG, PNG and WebP by content", () => {
    expect(sniffImageType(bytes(...JPEG))).toBe("jpeg");
    expect(sniffImageType(bytes(...PNG))).toBe("png");
    expect(sniffImageType(bytes(...WEBP))).toBe("webp");
  });
  it("refuses GIF, PDF, HTML, SVG, executables and empty input", () => {
    const text = (s: string) => new TextEncoder().encode(s);
    expect(sniffImageType(text("GIF89a......"))).toBeNull();
    expect(sniffImageType(text("%PDF-1.7"))).toBeNull();
    expect(sniffImageType(text("<html><script>alert(1)</script>"))).toBeNull();
    expect(sniffImageType(text('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(sniffImageType(bytes(0x4d, 0x5a, 0x90, 0))).toBeNull();
    expect(sniffImageType(bytes())).toBeNull();
  });
  it("is not fooled by a RIFF container that is not WebP", () => {
    expect(sniffImageType(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45))).toBeNull();
  });
});

describe("checkUpload", () => {
  it("accepts a small real image", () => {
    expect(checkUpload(bytes(...JPEG))).toEqual({ ok: true, kind: "jpeg" });
  });
  it("rejects empty files, wrong types and anything over 10 MB", () => {
    expect(checkUpload(bytes())).toMatchObject({ ok: false, reason: "empty" });
    expect(checkUpload(new TextEncoder().encode("not an image"))).toMatchObject({ ok: false, reason: "unsupported_type" });
    const big = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    big.set(JPEG);
    expect(checkUpload(big)).toMatchObject({ ok: false, reason: "too_large" });
  });
  it("allows exactly 10 MB", () => {
    const edge = new Uint8Array(MAX_UPLOAD_BYTES);
    edge.set(JPEG);
    expect(checkUpload(edge).ok).toBe(true);
  });
});
