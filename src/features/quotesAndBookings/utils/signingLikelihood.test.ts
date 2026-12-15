import { describe, expect, it } from "vitest";
import {
  SIGNING_LIKELIHOOD_ERROR,
  SIGNING_LIKELIHOOD_PRESETS,
  formatSigningLikelihood,
  isSigningLikelihood,
  parseSigningLikelihood,
  showsSigningLikelihood,
  signingLikelihoodCaughtUp,
  shownSigningLikelihood,
  stepSigningLikelihood,
  typedSigningLikelihoodChange,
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

describe("SIGNING_LIKELIHOOD_PRESETS", () => {
  it("are the five quick buttons, each a value the database accepts", () => {
    expect([...SIGNING_LIKELIHOOD_PRESETS]).toEqual([0, 25, 50, 75, 100]);
    for (const preset of SIGNING_LIKELIHOOD_PRESETS) expect(isSigningLikelihood(preset)).toBe(true);
  });
});

describe("stepSigningLikelihood", () => {
  it.each([
    ["40", 1, "41"],
    ["40", -1, "39"],
    ["40", 10, "50"],
    ["40", -10, "30"],
    [" 7 ", 1, "8"],
    ["007", 1, "8"],
  ])("moves %j by %i to %j", (text, delta, expected) => {
    expect(stepSigningLikelihood(text, delta)).toBe(expected);
  });

  it("stops at the ends and never leaves 0 to 100", () => {
    expect(stepSigningLikelihood("100", 1)).toBe("100");
    expect(stepSigningLikelihood("95", 10)).toBe("100");
    expect(stepSigningLikelihood("0", -1)).toBe("0");
    expect(stepSigningLikelihood("4", -10)).toBe("0");
  });

  it("starts at 0 on plus and at 100 on minus when there is no usable number", () => {
    for (const text of ["", "  ", "abc", "37.5", "-3", "101"]) {
      expect(stepSigningLikelihood(text, 1)).toBe("0");
      expect(stepSigningLikelihood(text, -1)).toBe("100");
    }
  });
});

describe("typedSigningLikelihoodChange", () => {
  it("gives the typed number when it is valid and differs from what is stored", () => {
    expect(typedSigningLikelihoodChange("63", 40)).toBe(63);
    expect(typedSigningLikelihoodChange(" 63 ", null)).toBe(63);
    expect(typedSigningLikelihoodChange("0", null)).toBe(0);
  });

  it("gives null, meaning nothing to save, for the stored value, an empty field or a bad entry", () => {
    expect(typedSigningLikelihoodChange("40", 40)).toBeNull();
    expect(typedSigningLikelihoodChange("", 40)).toBeNull();
    for (const bad of ["101", "-1", "37.5", "abc", "12abc"]) {
      expect(typedSigningLikelihoodChange(bad, 40)).toBeNull();
    }
  });
});

describe("shownSigningLikelihood", () => {
  it("shows what was just saved while the page still holds the old value", () => {
    expect(shownSigningLikelihood({ to: 50 }, 25)).toBe(50);
    expect(shownSigningLikelihood({ to: null }, 25)).toBeNull();
    expect(shownSigningLikelihood({ to: 0 }, null)).toBe(0);
  });

  it("shows the page's value when nothing was saved here", () => {
    expect(shownSigningLikelihood(null, 25)).toBe(25);
    expect(shownSigningLikelihood(null, null)).toBeNull();
  });
});

describe("signingLikelihoodCaughtUp", () => {
  it("is true when nothing was saved here, or the page now holds the saved value", () => {
    expect(signingLikelihoodCaughtUp(null, 25)).toBe(true);
    expect(signingLikelihoodCaughtUp({ to: 50 }, 50)).toBe(true);
    expect(signingLikelihoodCaughtUp({ to: null }, null)).toBe(true);
  });

  it("is false while the page still holds something else, so the saved value stays on show", () => {
    expect(signingLikelihoodCaughtUp({ to: 50 }, 25)).toBe(false);
    expect(signingLikelihoodCaughtUp({ to: 0 }, null)).toBe(false);
    expect(signingLikelihoodCaughtUp({ to: null }, 25)).toBe(false);
  });
});
