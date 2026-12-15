import { describe, expect, it } from "vitest";
import {
  SIGNING_LIKELIHOOD_ERROR,
  formatSigningLikelihood,
  isSigningLikelihood,
  parseSigningLikelihood,
  showsSigningLikelihood,
} from "./signingLikelihood";

// Spec: docs/specs/signing-likelihood.md §3.3 and §4.

describe("parseSigningLikelihood", () => {
  it.each([
    ["0", 0],
    ["100", 100],
    ["37", 37],
    [" 50 ", 50],
    ["007", 7],
  ])("accepts %j as %i", (text, value) => {
    expect(parseSigningLikelihood(text)).toEqual({ ok: true, value });
  });

  it.each(["-1", "101", "37.5", "12abc", "1e2", "+5", "NaN", "", "   ", "1,5", "٣"])(
    "rejects %j",
    (text) => {
      expect(parseSigningLikelihood(text)).toEqual({ ok: false });
    },
  );

  it("is not fooled by a very long string of digits", () => {
    expect(parseSigningLikelihood("9".repeat(400))).toEqual({ ok: false });
  });
});

describe("isSigningLikelihood", () => {
  it("is true for a whole number from 0 to 100 and for nothing else", () => {
    for (const ok of [0, 1, 99, 100]) expect(isSigningLikelihood(ok)).toBe(true);
    for (const bad of [-1, 101, 37.5, NaN, Infinity, null, undefined, "40"]) {
      expect(isSigningLikelihood(bad)).toBe(false);
    }
  });
});

describe("formatSigningLikelihood", () => {
  it("writes a percent, and a dash for not set", () => {
    expect(formatSigningLikelihood(40)).toBe("40%");
    expect(formatSigningLikelihood(0)).toBe("0%");
    expect(formatSigningLikelihood(100)).toBe("100%");
    expect(formatSigningLikelihood(null)).toBe("—");
  });
});

describe("showsSigningLikelihood", () => {
  it("is true while the quote is New or Quote Sent only", () => {
    expect(showsSigningLikelihood("draft")).toBe(true);
    expect(showsSigningLikelihood("quoted")).toBe(true);
    for (const status of ["booked", "unsigned_changes", "lost", null, undefined, "other"]) {
      expect(showsSigningLikelihood(status)).toBe(false);
    }
  });
});

describe("SIGNING_LIKELIHOOD_ERROR", () => {
  it("is the message the spec names", () => {
    expect(SIGNING_LIKELIHOOD_ERROR).toBe("Enter a whole number from 0 to 100");
  });
});
