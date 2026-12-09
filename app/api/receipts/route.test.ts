import { beforeEach, describe, expect, it, vi } from "vitest";

// Consent gating at the route: no tick, no processing; and the upload checks run before any
// paid call. The Supabase and Gemini layers are mocked and asserted untouched.
const { rpc, from, parse } = vi.hoisted(() => ({
  rpc: vi.fn(async () => ({ data: true, error: null })),
  from: vi.fn(() => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: [], error: null }) }) }) })),
  parse: vi.fn(),
}));

vi.mock("@/lib/supabaseServer", () => ({
  currentUser: vi.fn(async () => ({ user: { id: "u1" }, db: { from: () => ({ select: () => ({ gte: async () => ({ count: 0, error: null }) }) }) } })),
  adminDb: vi.fn(() => ({ rpc, from, storage: { from: () => ({ upload: vi.fn(), remove: vi.fn() }) } })),
}));
vi.mock("@/lib/receipt/gemini", async (orig) => ({ ...(await orig<typeof import("@/lib/receipt/gemini")>()), parseReceiptImage: parse, guessProducts: vi.fn() }));
vi.mock("@/lib/rateLimit", () => ({ rateLimit: () => ({ ok: true, retryAfter: 0 }), clientIp: () => "test" }));

import { currentUser } from "@/lib/supabaseServer";
import { POST } from "./route";

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46]);

function request(parts: Record<string, string | File>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(parts)) form.set(k, v);
  return new Request("http://localhost/api/receipts", { method: "POST", body: form });
}

beforeEach(() => {
  process.env.GEMINI_API_KEY = "test-key";
  vi.clearAllMocks();
});

describe("POST /api/receipts gating", () => {
  it("401 when not signed in", async () => {
    vi.mocked(currentUser).mockResolvedValueOnce(null);
    const res = await POST(request({ file: new File([JPEG], "r.jpg"), consent: "yes" }));
    expect(res.status).toBe(401);
  });
  it("400 without the consent tick, and Gemini and the counter are never touched", async () => {
    const res = await POST(request({ file: new File([JPEG], "r.jpg", { type: "image/jpeg" }) }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/tick the box/i);
    const res2 = await POST(request({ file: new File([JPEG], "r.jpg"), consent: "on" }));
    expect(res2.status).toBe(400);
    expect(parse).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
  it("400 for a file that only claims to be an image", async () => {
    const fake = new File(["<html><script>alert(1)</script></html>"], "receipt.jpg", { type: "image/jpeg" });
    const res = await POST(request({ file: fake, consent: "yes" }));
    expect(res.status).toBe(400);
    expect(parse).not.toHaveBeenCalled();
  });
  it("413 over 10 MB, before reading the image", async () => {
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "big.jpg", { type: "image/jpeg" });
    const res = await POST(request({ file: big, consent: "yes" }));
    expect(res.status).toBe(413);
    expect(parse).not.toHaveBeenCalled();
  });
  it("400 when no file is sent", async () => {
    const res = await POST(request({ consent: "yes" }));
    expect(res.status).toBe(400);
  });
});
