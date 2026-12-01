import { describe, expect, it } from "vitest";
import { DASH, csvDollars, csvPercent, formatDollars, formatPercent } from "./roiFormat";

// docs/specs/accountant-roi-05-tab.md §2.1 (Rounding) and §6; D15, D16 and D23 of the plan.
// The numbers of E11 (plan §1): revenue 3,895, costs 810, profit 3,085, ROI 380.86%, margin 79.20%.
// The raw ROI and margin below are the exact quotients, not rounded.
const E11_ROI = (3085 / 810) * 100; // 380.8641975308642
const E11_MARGIN = (3085 / 3895) * 100; // 79.20410783055199

describe("DASH", () => {
  it("is the em dash of D15", () => {
    expect(DASH).toBe("—");
  });
});

describe("formatDollars (D16)", () => {
  it("writes whole dollars with a thousands separator", () => {
    expect(formatDollars(389500)).toBe("$3,895"); // the revenue of E11
    expect(formatDollars(81000)).toBe("$810");
    expect(formatDollars(308500)).toBe("$3,085");
  });

  it("puts the minus sign before the dollar sign", () => {
    expect(formatDollars(-123400)).toBe("-$1,234");
  });

  it("writes $0 for zero", () => {
    expect(formatDollars(0)).toBe("$0");
  });

  it("writes $0, never -$0, for 0.4 dollars and for -0.4 dollars", () => {
    expect(formatDollars(40)).toBe("$0");
    expect(formatDollars(-40)).toBe("$0");
  });

  it("rounds a half dollar away from zero, both ways", () => {
    expect(formatDollars(50)).toBe("$1");
    expect(formatDollars(150)).toBe("$2");
    expect(formatDollars(250)).toBe("$3"); // not the even 2
    expect(formatDollars(-50)).toBe("-$1");
    expect(formatDollars(-250)).toBe("-$3");
  });

  it("rounds the exact dollars, not whole cents: cents may carry a fraction", () => {
    expect(formatDollars(389549.9)).toBe("$3,895"); // 3,895.499 dollars
    expect(formatDollars(389550)).toBe("$3,896"); // 3,895.50 dollars
    expect(formatDollars(123456.7)).toBe("$1,235"); // 1,234.567 dollars
  });

  it("groups thousands of thousands", () => {
    expect(formatDollars(123456789)).toBe("$1,234,568");
    expect(formatDollars(-123456789)).toBe("-$1,234,568");
  });
});

describe("formatPercent (D15, D16)", () => {
  it("writes two decimals and a percent sign (E11)", () => {
    expect(formatPercent(E11_ROI)).toBe("380.86%");
    expect(formatPercent(E11_MARGIN)).toBe("79.20%");
  });

  it("keeps the two decimals of a round number and of zero", () => {
    expect(formatPercent(-100)).toBe("-100.00%");
    expect(formatPercent(0)).toBe("0.00%");
  });

  it("rounds a half away from zero, both ways", () => {
    expect(formatPercent(0.125)).toBe("0.13%");
    expect(formatPercent(-0.125)).toBe("-0.13%");
  });

  it("groups thousands, as the dollars do", () => {
    expect(formatPercent(1234.567)).toBe("1,234.57%");
    expect(formatPercent(1180000)).toBe("1,180,000.00%");
  });

  it("is the dash when there is no number", () => {
    expect(formatPercent(null)).toBe(DASH);
  });
});

describe("csvDollars (D23)", () => {
  it("writes whole dollars with no symbol and no separator", () => {
    expect(csvDollars(389500)).toBe("3895");
    expect(csvDollars(81000)).toBe("810");
    expect(csvDollars(308500)).toBe("3085");
    expect(csvDollars(123456789)).toBe("1234568");
  });

  it("keeps the minus sign of a negative value", () => {
    expect(csvDollars(-123400)).toBe("-1234");
  });

  it("writes 0, never -0, for zero and for 0.4 dollars either way", () => {
    expect(csvDollars(0)).toBe("0");
    expect(csvDollars(40)).toBe("0");
    expect(csvDollars(-40)).toBe("0");
  });

  it("rounds a half dollar away from zero, as the screen does", () => {
    expect(csvDollars(50)).toBe("1");
    expect(csvDollars(250)).toBe("3");
    expect(csvDollars(-50)).toBe("-1");
    expect(csvDollars(-250)).toBe("-3");
  });
});

describe("csvPercent (D23)", () => {
  it("writes two decimals with no percent sign (E11)", () => {
    expect(csvPercent(E11_ROI)).toBe("380.86");
    expect(csvPercent(E11_MARGIN)).toBe("79.20");
  });

  it("keeps the minus sign and the two decimals", () => {
    expect(csvPercent(-100)).toBe("-100.00");
    expect(csvPercent(0)).toBe("0.00");
  });

  it("writes no thousands separator", () => {
    expect(csvPercent(1234.567)).toBe("1234.57");
  });

  it("is an empty cell where the screen has the dash", () => {
    expect(csvPercent(null)).toBe("");
  });
});
