import { describe, expect, it } from "vitest";
import {
  DASH,
  csvDollars,
  csvPercent,
  formatDay,
  formatDollars,
  formatMoney,
  formatPercent,
  roiRangeLabel,
} from "./roiFormat";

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
    expect(formatDollars(389500, "USD")).toBe("$3,895"); // the revenue of E11
    expect(formatDollars(81000, "USD")).toBe("$810");
    expect(formatDollars(308500, "USD")).toBe("$3,085");
  });

  it("puts the minus sign before the dollar sign", () => {
    expect(formatDollars(-123400, "USD")).toBe("-$1,234");
  });

  it("writes $0 for zero", () => {
    expect(formatDollars(0, "USD")).toBe("$0");
  });

  it("writes $0, never -$0, for 0.4 dollars and for -0.4 dollars", () => {
    expect(formatDollars(40, "USD")).toBe("$0");
    expect(formatDollars(-40, "USD")).toBe("$0");
  });

  it("rounds a half dollar away from zero, both ways", () => {
    expect(formatDollars(50, "USD")).toBe("$1");
    expect(formatDollars(150, "USD")).toBe("$2");
    expect(formatDollars(250, "USD")).toBe("$3"); // not the even 2
    expect(formatDollars(-50, "USD")).toBe("-$1");
    expect(formatDollars(-250, "USD")).toBe("-$3");
  });

  it("rounds the exact dollars, not whole cents: cents may carry a fraction", () => {
    expect(formatDollars(389549.9, "USD")).toBe("$3,895"); // 3,895.499 dollars
    expect(formatDollars(389550, "USD")).toBe("$3,896"); // 3,895.50 dollars
    expect(formatDollars(123456.7, "USD")).toBe("$1,235"); // 1,234.567 dollars
  });

  it("groups thousands of thousands", () => {
    expect(formatDollars(123456789, "USD")).toBe("$1,234,568");
    expect(formatDollars(-123456789, "USD")).toBe("-$1,234,568");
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

// docs/specs/accountant-roi-07-breakdown.md §2.1 and §5 (D39): the modal shows cents and days.
describe("formatMoney (D39)", () => {
  it("writes dollars and cents with a thousands separator", () => {
    expect(formatMoney(194_750, "USD")).toBe("$1,947.50");
    expect(formatMoney(100_000, "USD")).toBe("$1,000.00");
    expect(formatMoney(389_500, "USD")).toBe("$3,895.00");
    expect(formatMoney(5, "USD")).toBe("$0.05");
  });

  it("writes C$ for CAD", () => {
    expect(formatMoney(194_750, "CAD")).toBe("C$1,947.50");
    expect(formatMoney(1_667_250, "CAD")).toBe("C$16,672.50");
  });

  it("puts the minus sign before the currency sign", () => {
    expect(formatMoney(-60_000, "USD")).toBe("-$600.00");
    expect(formatMoney(-60_000, "CAD")).toBe("-C$600.00");
    expect(formatMoney(-46_723.635, "USD")).toBe("-$467.24");
  });

  it("writes 0.00 for zero", () => {
    expect(formatMoney(0, "USD")).toBe("$0.00");
    expect(formatMoney(0, "CAD")).toBe("C$0.00");
  });

  it("writes a value that rounds to 0.00 with no sign, never -$0.00", () => {
    expect(formatMoney(-0.4, "USD")).toBe("$0.00");
    expect(formatMoney(-0, "USD")).toBe("$0.00");
    expect(formatMoney(0.4, "USD")).toBe("$0.00");
    expect(formatMoney(-0.4, "CAD")).toBe("C$0.00");
  });

  it("rounds a half cent away from zero, both ways, on the exact value", () => {
    expect(formatMoney(0.5, "USD")).toBe("$0.01");
    expect(formatMoney(-0.5, "USD")).toBe("-$0.01");
    expect(formatMoney(342_776.35, "USD")).toBe("$3,427.76"); // B2: the exact sum is 3,427.7635
    expect(formatMoney(142_153.284, "USD")).toBe("$1,421.53"); // B3: C$1,947.50 at 1.37
  });

  it("groups thousands of thousands", () => {
    expect(formatMoney(123_456_789, "USD")).toBe("$1,234,567.89");
  });
});

describe("formatDay", () => {
  it("writes a day as Mar 5, 2031, with no zero before the day", () => {
    expect(formatDay("2031-03-05")).toBe("Mar 5, 2031");
    expect(formatDay("2026-11-30")).toBe("Nov 30, 2026");
    expect(formatDay("2026-10-01")).toBe("Oct 1, 2026");
  });

  it("does not shift the day with the time zone", () => {
    expect(formatDay("2026-01-01")).toBe("Jan 1, 2026");
    expect(formatDay("2026-12-31")).toBe("Dec 31, 2026");
  });

  it("keeps what it cannot read as it is", () => {
    expect(formatDay("not a day")).toBe("not a day");
    expect(formatDay("")).toBe("");
  });
});

describe("roiRangeLabel", () => {
  it("writes both ends with an en dash", () => {
    expect(roiRangeLabel({ from: "2026-10-01", to: "2026-12-31" })).toBe(
      "Oct 1, 2026 – Dec 31, 2026",
    );
  });

  it("writes From when there is no end, and Until when there is no start", () => {
    expect(roiRangeLabel({ from: "2026-10-01", to: null })).toBe("From Oct 1, 2026");
    expect(roiRangeLabel({ from: null, to: "2026-12-31" })).toBe("Until Dec 31, 2026");
  });

  it("writes All time when there is neither", () => {
    expect(roiRangeLabel({ from: null, to: null })).toBe("All time");
  });

  it("writes a one-day range with both ends", () => {
    expect(roiRangeLabel({ from: "2026-11-10", to: "2026-11-10" })).toBe(
      "Nov 10, 2026 – Nov 10, 2026",
    );
  });
});

// docs/specs/accountant-roi-09-currency-switch.md §1 (R31) and §3 (E46): the table in CAD.
describe("formatDollars in CAD (D52)", () => {
  it("writes C$ in front of whole dollars: C$3,895, C$810", () => {
    expect(formatDollars(389500, "CAD")).toBe("C$3,895");
    expect(formatDollars(81000, "CAD")).toBe("C$810");
  });

  it("puts the minus sign before the C$: -C$1,234", () => {
    expect(formatDollars(-123400, "CAD")).toBe("-C$1,234");
  });

  it("writes C$0 for nothing, and never -C$0 for a value that rounds to 0", () => {
    expect(formatDollars(0, "CAD")).toBe("C$0");
    expect(formatDollars(40, "CAD")).toBe("C$0");
    expect(formatDollars(-40, "CAD")).toBe("C$0");
  });

  it("rounds a half away from zero and groups thousands, as in USD", () => {
    expect(formatDollars(250, "CAD")).toBe("C$3");
    expect(formatDollars(-250, "CAD")).toBe("-C$3");
    expect(formatDollars(123456789, "CAD")).toBe("C$1,234,568");
  });

  it("writes $ for USD and C$ for CAD, the same number differently", () => {
    expect(formatDollars(670615, "USD")).toBe("$6,706");
    expect(formatDollars(670615, "CAD")).toBe("C$6,706");
  });

  it("the file is the same in both currencies: no symbol (D23)", () => {
    expect(csvDollars(389500)).toBe("3895");
    expect(csvDollars(-123400)).toBe("-1234");
    expect(csvDollars(0)).toBe("0");
  });
});
