import { describe, expect, it } from "vitest";
import { bearerToken, secretMatches } from "../cronAuth";
import { geminiDailyCap, startOfUtcDay } from "./limits";
import { chainFromStoreName } from "./store";

describe("chainFromStoreName", () => {
  it("groups store numbers and punctuation into one chain key", () => {
    expect(chainFromStoreName("KROGER #123")).toBe("kroger");
    expect(chainFromStoreName("Kroger Marketplace 0456")).toBe("kroger");
    expect(chainFromStoreName("Walmart Supercenter #1")).toBe("walmart");
    expect(chainFromStoreName("Joe's Corner Market 7")).toBe("joe's corner market");
  });
  it("falls back to unknown and caps length", () => {
    expect(chainFromStoreName("###")).toBe("unknown");
    expect(chainFromStoreName("a".repeat(100)).length).toBeLessThanOrEqual(40);
  });
});

describe("cron secret", () => {
  it("matches only the exact secret", () => {
    expect(secretMatches("s3cret", "s3cret")).toBe(true);
    expect(secretMatches("s3cret!", "s3cret")).toBe(false);
    expect(secretMatches("", "s3cret")).toBe(false);
    expect(secretMatches(null, "s3cret")).toBe(false);
  });
  it("never matches when no secret is configured", () => {
    expect(secretMatches("anything", undefined)).toBe(false);
    expect(secretMatches("", "")).toBe(false);
  });
  it("reads a bearer header", () => {
    expect(bearerToken("Bearer abc")).toBe("abc");
    expect(bearerToken("Basic abc")).toBeNull();
    expect(bearerToken(null)).toBeNull();
  });
});

describe("limits", () => {
  it("reads the Gemini cap with a safe default", () => {
    expect(geminiDailyCap({})).toBe(100);
    expect(geminiDailyCap({ GEMINI_DAILY_CAP: "250" })).toBe(250);
    expect(geminiDailyCap({ GEMINI_DAILY_CAP: "-5" })).toBe(100);
    expect(geminiDailyCap({ GEMINI_DAILY_CAP: "abc" })).toBe(100);
    expect(geminiDailyCap({ GEMINI_DAILY_CAP: "999999" })).toBe(100);
  });
  it("starts the day at UTC midnight", () => {
    expect(startOfUtcDay(new Date("2026-12-08T23:59:59Z"))).toBe("2026-12-08T00:00:00.000Z");
  });
});
