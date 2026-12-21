import { describe, expect, it } from "vitest";
import { nextPollMs, shouldPoll, simulateStarts, startSlots, START_LIMIT } from "./rate";
import { CLOTHSY_ERRORS, describeError } from "@/lib/clothsy/errors";
import { assertResultUrl } from "@/lib/clothsy/client";
import { canSpend, costOf } from "@/lib/claude/budget";
import { withXmp } from "@/lib/clothsy/mock";
import { hasAiLabel, sniffImage } from "@/lib/storage";

describe("start window", () => {
  it("16 simultaneous requests never exceed 11 starts in any rolling 60 s", () => {
    const starts = simulateStarts(Array(16).fill(0));
    expect(starts).toHaveLength(16);
    for (const t of starts) expect(starts.filter((s) => s >= t && s < t + 60_000).length).toBeLessThan(START_LIMIT);
    expect(starts.filter((s) => s < 60_000)).toHaveLength(11);
  });
  it("slots shrink with recent starts", () => {
    expect(startSlots(0)).toBe(11);
    expect(startSlots(11)).toBe(0);
    expect(startSlots(20)).toBe(0);
  });
});

describe("poll budget", () => {
  it("never faster than 2.5 s and grows with pending count", () => {
    expect(nextPollMs(1)).toBe(2500);
    expect(nextPollMs(10)).toBe(12_000);
    expect(nextPollMs(20)).toBeGreaterThan(nextPollMs(10));
  });
  it("dedupes polls of one render", () => {
    expect(shouldPoll(null, 0)).toBe(true);
    expect(shouldPoll(1000, 2000)).toBe(false);
    expect(shouldPoll(1000, 3500)).toBe(true);
  });
});

describe("error map", () => {
  it.each(["RATE_LIMITED", "INTERNAL_ERROR", "START_FAILED", "UNAVAILABLE", "CONNECTION_ERROR"])("%s is retryable", (c) => expect(describeError(c).retryable).toBe(true));
  it.each(["MISSING_IDEMPOTENCY_KEY", "INVALID_IMAGE_URL", "UNSUPPORTED_IMAGE", "INVALID_IMAGE_ID", "INVALID_API_KEY", "INSUFFICIENT_CREDITS", "CONSENT_REQUIRED", "IMAGE_TOO_LARGE", "PERSON_PHOTO_REJECTED", "IMAGE_REJECTED", "GARMENT_REJECTED"])("%s is not retryable", (c) => expect(describeError(c).retryable).toBe(false));
  it("every code has a message; unknown codes are generic and not retryable", () => {
    for (const info of Object.values(CLOTHSY_ERRORS)) expect(info.message.length).toBeGreaterThan(10);
    expect(describeError("WHAT")).toMatchObject({ retryable: false });
  });
});

describe("SSRF guard", () => {
  it("only allows https on Clothsy's API host", () => {
    expect(() => assertResultUrl("https://api.clothsyai.fabricvton.com/i/abc")).not.toThrow();
    for (const bad of ["http://api.clothsyai.fabricvton.com/i/a", "https://evil.com/i/a", "https://api.clothsyai.fabricvton.com.evil.com/x", "https://api.clothsyai.fabricvton.com:8443/x", "https://169.254.169.254/latest"])
      expect(() => assertResultUrl(bad)).toThrow();
  });
});

describe("AI budget guard", () => {
  it("refuses the call that would cross the cap", () => {
    expect(canSpend(1.4, 1.5)).toBe(true);
    expect(canSpend(1.48, 1.5)).toBe(false);
  });
  it("refuses budgets above $2.00", () => expect(canSpend(0, 2.5)).toBe(false));
  it("prices Opus 5.5 usage", () => { expect(costOf({ input_tokens: 1_000_000, output_tokens: 0 })).toBeCloseTo(4); expect(costOf({ input_tokens: 2000, output_tokens: 500 })).toBeCloseTo(0.018); });
});

describe("AI label preservation", () => {
  it("finds the XMP marker and keeps a valid JPEG", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 2, 0xff, 0xd9]);
    expect(hasAiLabel(jpeg)).toBe(false);
    const labelled = withXmp(jpeg);
    expect(hasAiLabel(labelled)).toBe(true);
    expect(sniffImage(labelled)).toBe("image/jpeg");
  });
});
