import { describe, expect, it } from "vitest";
import type { RoiEarning } from "./bleacherEarnings";
import type { RoiBleacher, RoiRange } from "./gpsCosts";
import { FIXED_RATES } from "./roiCurrency";
import { inRange, percentOf, roiNumbers } from "./roiNumbers";
import type { RoiCost } from "./trackerCosts";

// docs/specs/accountant-roi-04-numbers.md §3 (E11, E14 to E18) and §5, and
// docs/specs/accountant-roi-09-currency-switch.md §1 and §3 (E41 to E44) for the shown currency.
// Every number below is the spec's; the GPS figures come from `gpsCents`, so a change there shows
// here.

const noRates = { rateFor: () => null };
const NOV: RoiRange = { from: "2026-11-01", to: "2026-11-30" };
const DEC: RoiRange = { from: "2026-12-01", to: "2026-12-31" };
const ALL_TIME: RoiRange = { from: null, to: null };
const TODAY = "2026-12-01";

const bleacher = (id: string, number: number | null, withGps = false): RoiBleacher => ({
  id,
  bleacher_number: number,
  linxup_device_id: withGps ? `LX-${id}` : null,
  created_at: withGps ? "2026-01-15T12:00:00.000Z" : null,
});
const earning = (
  bleacherId: string,
  day: string,
  cents: number,
  currency: "USD" | "CAD" = "USD",
): RoiEarning => ({ bleacherId, day, currency, cents });
const cost = (
  bleacherId: string,
  day: string,
  cents: number,
  currency: "USD" | "CAD" = "USD",
): RoiCost => ({ bleacherId, day, currency, cents, kind: "tracker", sourceId: "T" });

function numbersOf(
  input: Partial<Parameters<typeof roiNumbers>[0]> & { bleachers: readonly RoiBleacher[] },
) {
  return roiNumbers({
    earnings: [],
    costs: [],
    range: ALL_TIME,
    today: TODAY,
    rates: noRates,
    currency: "USD",
    ...input,
  });
}

describe("percentOf", () => {
  // E11
  it("works out the user's ROI and margin: 3,085 of 810 and of 3,895", () => {
    expect(percentOf(308_500, 81_000)).toBeCloseTo(380.8641975, 6);
    expect(percentOf(308_500, 389_500)).toBeCloseTo(79.2041078, 6);
  });

  // E11
  it("gives null when the whole is 0", () => {
    expect(percentOf(308_500, 0)).toBeNull();
    expect(percentOf(0, 0)).toBeNull();
  });

  it("gives 0, not null, when the part is 0", () => {
    expect(percentOf(0, 100)).toBe(0);
  });

  it("treats a whole below one millionth of a cent as 0 (float dust)", () => {
    expect(percentOf(5, 1e-12)).toBeNull();
    expect(percentOf(5, -1e-12)).toBeNull();
    expect(percentOf(5, 1e-7)).toBeNull();
    expect(percentOf(5, 1e-5)).not.toBeNull();
  });

  it("works with a negative whole", () => {
    expect(percentOf(-7_000, -5_000)).toBeCloseTo(140, 9);
  });
});

describe("inRange", () => {
  // E15
  it("takes a day equal to from or to, both ends included", () => {
    expect(inRange("2026-11-01", NOV)).toBe(true);
    expect(inRange("2026-11-30", NOV)).toBe(true);
    expect(inRange("2026-11-15", NOV)).toBe(true);
  });

  // E15
  it("leaves out the day before from and the day after to", () => {
    expect(inRange("2026-10-31", NOV)).toBe(false);
    expect(inRange("2026-12-01", NOV)).toBe(false);
  });

  // E15
  it("takes an empty end as no limit", () => {
    expect(inRange("1999-01-01", { from: null, to: "2026-11-30" })).toBe(true);
    expect(inRange("2026-12-01", { from: null, to: "2026-11-30" })).toBe(false);
    expect(inRange("2099-01-01", { from: "2026-11-01", to: null })).toBe(true);
    expect(inRange("2026-10-31", { from: "2026-11-01", to: null })).toBe(false);
  });

  // E15
  it("takes every day when both ends are empty (All time)", () => {
    expect(inRange("1999-01-01", ALL_TIME)).toBe(true);
    expect(inRange("2099-12-31", ALL_TIME)).toBe(true);
  });

  it("takes no day when the start is after the end", () => {
    const inverted = { from: "2026-11-30", to: "2026-11-01" };
    expect(inRange("2026-11-01", inverted)).toBe(false);
    expect(inRange("2026-11-15", inverted)).toBe(false);
    expect(inRange("2026-11-30", inverted)).toBe(false);
  });
});

describe("roiNumbers: the numbers of a bleacher", () => {
  // E14
  it("works out a whole row: revenue, costs with GPS, profit, ROI and margin", () => {
    const { rows } = numbersOf({
      bleachers: [bleacher("B1", 7, true)],
      earnings: [earning("B1", "2026-11-03", 389_500)],
      costs: [
        cost("B1", "2026-11-05", 30_000),
        cost("B1", "2026-11-12", 30_000),
        cost("B1", "2026-11-10", 20_000),
      ],
      range: NOV,
    });
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row.bleacherId).toBe("B1");
    expect(row.bleacherNumber).toBe(7);
    expect(row.revenueCents).toBe(389_500);
    expect(row.costsCents).toBeCloseTo(80_986.3, 1);
    expect(row.profitCents).toBeCloseTo(308_513.7, 1);
    expect(row.roi).toBeCloseTo(380.9455, 4);
    expect(row.margin).toBeCloseTo(79.2076, 4);
  });

  // E14
  it("counts only the amounts of the range: in December the same bleacher has only GPS", () => {
    const { rows } = numbersOf({
      bleachers: [bleacher("B1", 7, true)],
      earnings: [earning("B1", "2026-11-03", 389_500)],
      costs: [
        cost("B1", "2026-11-05", 30_000),
        cost("B1", "2026-11-12", 30_000),
        cost("B1", "2026-11-10", 20_000),
      ],
      range: DEC,
    });
    const row = rows[0];
    expect(row.revenueCents).toBe(0);
    expect(row.costsCents).toBeCloseTo(32.88, 2);
    expect(row.profitCents).toBeCloseTo(-32.88, 2);
    expect(row.roi).toBeCloseTo(-100, 9);
    expect(row.margin).toBeNull();
  });

  it("takes the amounts on the first and the last day of the range", () => {
    const { rows } = numbersOf({
      bleachers: [bleacher("B1", 1)],
      earnings: [
        earning("B1", "2026-10-31", 1_000),
        earning("B1", "2026-11-01", 2_000),
        earning("B1", "2026-11-30", 4_000),
        earning("B1", "2026-12-01", 8_000),
      ],
      range: NOV,
    });
    expect(rows[0].revenueCents).toBe(6_000);
  });

  it("adds GPS to the costs with an All time range, up to today", () => {
    // Created 2026-10-30: 33 days to 2026-12-01 are $10.85 (E10 of the plan).
    const { rows } = numbersOf({
      bleachers: [{ ...bleacher("B1", 1, true), created_at: "2026-10-30T12:00:00.000Z" }],
    });
    expect(rows[0].costsCents).toBeCloseTo(1_084.93, 2);
    expect(rows[0].revenueCents).toBe(0);
  });

  it("stops GPS at today even when the range ends later", () => {
    const { rows } = numbersOf({
      bleachers: [{ ...bleacher("B1", 1, true), created_at: "2026-11-30T12:00:00.000Z" }],
      range: { from: "2026-11-01", to: "2026-12-31" },
    });
    // Nov 30 and Dec 1: two days.
    expect(rows[0].costsCents).toBeCloseTo((12_000 / 365) * 2, 9);
  });

  it("gives no GPS to a bleacher with no device", () => {
    const { rows } = numbersOf({ bleachers: [bleacher("B1", 1, false)], range: NOV });
    expect(rows[0].costsCents).toBe(0);
  });

  // E11, D15
  it("gives ROI -100 and no margin when the revenue is 0 and the costs are above 0", () => {
    const { rows } = numbersOf({
      bleachers: [bleacher("B1", 1)],
      costs: [cost("B1", "2026-11-05", 20_000)],
    });
    expect(rows[0].revenueCents).toBe(0);
    expect(rows[0].costsCents).toBe(20_000);
    expect(rows[0].profitCents).toBe(-20_000);
    expect(rows[0].roi).toBe(-100);
    expect(rows[0].margin).toBeNull();
  });

  // E11, D15
  it("gives no ROI when the costs are 0", () => {
    const { rows } = numbersOf({
      bleachers: [bleacher("B1", 1)],
      earnings: [earning("B1", "2026-11-05", 10_000)],
    });
    expect(rows[0].costsCents).toBe(0);
    expect(rows[0].profitCents).toBe(10_000);
    expect(rows[0].roi).toBeNull();
    expect(rows[0].margin).toBe(100);
  });

  it("works a negative revenue out as it is: a refund larger than the payments", () => {
    const { rows } = numbersOf({
      bleachers: [bleacher("B1", 1)],
      earnings: [earning("B1", "2026-11-03", 10_000), earning("B1", "2026-11-20", -15_000)],
      costs: [cost("B1", "2026-11-05", 2_000)],
    });
    const row = rows[0];
    expect(row.revenueCents).toBe(-5_000);
    expect(row.profitCents).toBe(-7_000);
    expect(row.roi).toBeCloseTo(-350, 9);
    expect(row.margin).toBeCloseTo(140, 9);
  });

  it("sums the work tracker and repair costs of one bleacher on different days", () => {
    const { rows } = numbersOf({
      bleachers: [bleacher("B1", 1)],
      earnings: [earning("B1", "2026-11-03", 100_000)],
      costs: [cost("B1", "2026-11-05", 30_000), cost("B1", "2026-11-10", 20_000)],
      range: NOV,
    });
    expect(rows[0].costsCents).toBe(50_000);
    expect(rows[0].profitCents).toBe(50_000);
    expect(rows[0].roi).toBeCloseTo(100, 9);
    expect(rows[0].margin).toBeCloseTo(50, 9);
  });

  it("converts a CAD amount with the rate of its day, exactly", () => {
    const { rows } = numbersOf({
      bleachers: [bleacher("B1", 1)],
      earnings: [earning("B1", "2026-11-03", 100_000, "CAD")],
      costs: [cost("B1", "2026-11-04", 50_000, "CAD")],
      rates: { rateFor: (day) => (day === "2026-11-03" ? 0.73 : 0.5) },
    });
    expect(rows[0].revenueCents).toBeCloseTo(73_000, 6);
    expect(rows[0].costsCents).toBeCloseTo(25_000, 6);
  });

  it("converts a CAD amount with 1.37 when the day has no rate (D20, D22)", () => {
    const { rows } = numbersOf({
      bleachers: [bleacher("B1", 1)],
      earnings: [earning("B1", "2026-03-07", 13_700, "CAD")],
    });
    expect(rows[0].revenueCents).toBe(10_000);
  });
});

describe("roiNumbers: float dust", () => {
  it("treats a revenue of 1e-17 as 0 for the margin, and ROI stays -100", () => {
    // 0.1 + 0.2 - 0.3 is 5.55e-17 in floating point, not 0.
    const { rows } = numbersOf({
      bleachers: [bleacher("B1", 1)],
      earnings: [
        earning("B1", "2026-11-03", 0.1),
        earning("B1", "2026-11-03", 0.2),
        earning("B1", "2026-11-03", -0.3),
      ],
      costs: [cost("B1", "2026-11-05", 20_000)],
    });
    expect(rows[0].revenueCents).not.toBe(0);
    expect(Math.abs(rows[0].revenueCents)).toBeLessThan(1e-6);
    expect(rows[0].margin).toBeNull();
    expect(rows[0].roi).toBeCloseTo(-100, 9);
  });

  it("treats costs of 1e-17 as 0 for the ROI", () => {
    const { rows } = numbersOf({
      bleachers: [bleacher("B1", 1)],
      earnings: [earning("B1", "2026-11-03", 10_000)],
      costs: [
        cost("B1", "2026-11-05", 0.1),
        cost("B1", "2026-11-05", 0.2),
        cost("B1", "2026-11-05", -0.3),
      ],
    });
    expect(rows[0].costsCents).not.toBe(0);
    expect(Math.abs(rows[0].costsCents)).toBeLessThan(1e-6);
    expect(rows[0].roi).toBeNull();
    expect(rows[0].margin).toBeCloseTo(100, 6);
  });
});

describe("roiNumbers: the list of bleachers", () => {
  // E16
  it("gives a row of zeros, with no ROI and no margin, to a bleacher with no amount and no GPS", () => {
    const { rows, fallbackCount } = numbersOf({
      bleachers: [bleacher("B1", 12)],
      range: NOV,
    });
    expect(rows).toEqual([
      {
        bleacherId: "B1",
        bleacherNumber: 12,
        revenueCents: 0,
        costsCents: 0,
        profitCents: 0,
        roi: null,
        margin: null,
      },
    ]);
    expect(fallbackCount).toBe(0);
  });

  it("gives no rows for no bleachers", () => {
    expect(numbersOf({ bleachers: [] }).rows).toEqual([]);
  });

  it("keeps the order of the list and the bleacher number, a missing one too", () => {
    const { rows } = numbersOf({
      bleachers: [bleacher("B3", 30), bleacher("B1", null), bleacher("B2", 20)],
    });
    expect(rows.map((r) => [r.bleacherId, r.bleacherNumber])).toEqual([
      ["B3", 30],
      ["B1", null],
      ["B2", 20],
    ]);
  });

  // E16, D13
  it("does not count the earnings and costs of a bleacher that is not in the list", () => {
    const { rows, fallbackCount } = numbersOf({
      bleachers: [bleacher("B1", 1)],
      earnings: [
        earning("B1", "2026-11-03", 1_000),
        earning("GONE", "2026-11-03", 9_999),
        // In the range and with no rate, so it would be counted if it were not left out.
        earning("GONE", "2026-11-04", 9_999, "CAD"),
      ],
      costs: [
        cost("B1", "2026-11-05", 400),
        cost("GONE", "2026-11-05", 7_777),
        cost("GONE", "2026-11-06", 7_777, "CAD"),
      ],
      range: NOV,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].revenueCents).toBe(1_000);
    expect(rows[0].costsCents).toBe(400);
    expect(rows[0].profitCents).toBe(600);
    expect(fallbackCount).toBe(0);
  });

  // E16
  it("gives equal rows to two bleachers with the same amounts", () => {
    const amounts = (id: string) => ({
      earnings: [earning(id, "2026-11-03", 50_000)],
      costs: [cost(id, "2026-11-05", 10_000)],
    });
    const { rows } = numbersOf({
      bleachers: [bleacher("A", 1, true), bleacher("B", 2, true)],
      earnings: [...amounts("A").earnings, ...amounts("B").earnings],
      costs: [...amounts("A").costs, ...amounts("B").costs],
      range: NOV,
    });
    expect({ ...rows[0], bleacherId: "x", bleacherNumber: 0 }).toEqual({
      ...rows[1],
      bleacherId: "x",
      bleacherNumber: 0,
    });
  });

  it("keeps the amounts of different bleachers apart", () => {
    const { rows } = numbersOf({
      bleachers: [bleacher("A", 1), bleacher("B", 2)],
      earnings: [earning("A", "2026-11-03", 1_000), earning("B", "2026-11-03", 3_000)],
      costs: [cost("B", "2026-11-05", 500)],
    });
    expect(rows.map((r) => [r.revenueCents, r.costsCents])).toEqual([
      [1_000, 0],
      [3_000, 500],
    ]);
  });
});

describe("roiNumbers: an inverted range", () => {
  it("gives every row zeros, GPS too, and counts no fallback", () => {
    const earnings = [earning("B1", "2026-11-15", 10_000), earning("B1", "2026-11-30", 1, "CAD")];
    const costs = [cost("B1", "2026-11-01", 5_000), cost("B1", "2026-11-15", 5_000, "CAD")];
    for (const range of [
      { from: "2026-11-30", to: "2026-11-01" },
      { from: "2026-12-20", to: "2026-12-10" },
      { from: "2027-06-01", to: "2026-01-01" },
    ]) {
      const { rows, fallbackCount } = numbersOf({
        bleachers: [bleacher("B1", 1, true)],
        earnings,
        costs,
        range,
      });
      expect(rows).toEqual([
        {
          bleacherId: "B1",
          bleacherNumber: 1,
          revenueCents: 0,
          costsCents: 0,
          profitCents: 0,
          roi: null,
          margin: null,
        },
      ]);
      expect(fallbackCount).toBe(0);
    }
  });
});

describe("roiNumbers: fallbackCount", () => {
  // E18
  it("counts the CAD amounts in the range that were converted with 1.37", () => {
    const { fallbackCount } = numbersOf({
      bleachers: [bleacher("B1", 1)],
      earnings: [earning("B1", "2026-11-03", 100_000, "CAD")], // has a rate
      costs: [
        cost("B1", "2026-11-05", 100, "CAD"), // no rate
        cost("B1", "2026-11-06", 100, "CAD"), // no rate
      ],
      range: NOV,
      rates: { rateFor: (day) => (day === "2026-11-03" ? 0.73 : null) },
    });
    expect(fallbackCount).toBe(2);
  });

  // E18
  it("does not count a CAD amount outside the range", () => {
    const { fallbackCount } = numbersOf({
      bleachers: [bleacher("B1", 1)],
      earnings: [earning("B1", "2026-10-31", 100, "CAD"), earning("B1", "2026-12-01", 100, "CAD")],
      costs: [cost("B1", "2026-11-05", 100, "CAD")],
      range: NOV,
    });
    expect(fallbackCount).toBe(1);
  });

  it("does not count USD amounts", () => {
    const { fallbackCount } = numbersOf({
      bleachers: [bleacher("B1", 1)],
      earnings: [earning("B1", "2026-11-03", 100)],
      costs: [cost("B1", "2026-11-05", 100)],
      range: NOV,
    });
    expect(fallbackCount).toBe(0);
  });

  it("is 0 with no CAD amount at all", () => {
    expect(numbersOf({ bleachers: [bleacher("B1", 1)] }).fallbackCount).toBe(0);
  });

  it("counts every amount, not every bleacher: two earnings of one bleacher are 2", () => {
    const { fallbackCount } = numbersOf({
      bleachers: [bleacher("B1", 1)],
      earnings: [earning("B1", "2026-03-07", 100, "CAD"), earning("B1", "2026-03-08", 100, "CAD")],
    });
    expect(fallbackCount).toBe(2);
  });
});

describe("roiNumbers: the inputs", () => {
  it("does not change the lists it is given", () => {
    const bleachers = Object.freeze([Object.freeze(bleacher("B1", 1, true))]);
    const earnings = Object.freeze([Object.freeze(earning("B1", "2026-11-03", 1_000, "CAD"))]);
    const costs = Object.freeze([Object.freeze(cost("B1", "2026-11-05", 400))]);
    expect(() =>
      roiNumbers({
        bleachers,
        earnings,
        costs,
        range: NOV,
        today: TODAY,
        rates: noRates,
        currency: "CAD",
      }),
    ).not.toThrow();
  });
});

// docs/specs/accountant-roi-09-currency-switch.md §1 (R27 to R30) and §3 (E41 to E44): every amount of
// a row is in the shown currency, at the fixed rate.
describe("roiNumbers: the shown currency (spec 09)", () => {
  const withFixed = (
    currency: "USD" | "CAD",
    input: Partial<Parameters<typeof roiNumbers>[0]> & { bleachers: readonly RoiBleacher[] },
  ) => numbersOf({ rates: FIXED_RATES, currency, ...input });

  // E41, E42, E43: a USD event of 389,500 and a CAD event of 137,000; a USD tracker of 30,000, a CAD
  // repair of 20,000 and 30 days of GPS.
  const mixed = {
    bleachers: [{ ...bleacher("B1", 1, true), created_at: "2026-11-01T12:00:00.000Z" }],
    earnings: [
      earning("B1", "2026-11-05", 389_500, "USD"),
      earning("B1", "2026-11-05", 137_000, "CAD"),
    ],
    costs: [cost("B1", "2026-11-06", 30_000, "USD"), cost("B1", "2026-11-07", 20_000, "CAD")],
    range: NOV,
  };
  const gps30 = (12_000 / 365) * 30;

  it("E41: revenue in USD is 389,500 + 100,000 and in CAD 533,615 + 137,000", () => {
    expect(withFixed("USD", mixed).rows[0].revenueCents).toBeCloseTo(489_500, 6);
    expect(withFixed("CAD", mixed).rows[0].revenueCents).toBeCloseTo(670_615, 6);
  });

  it("E42: costs in USD are 30,000 + 14,598.54 + GPS and in CAD 41,100 + 20,000 + GPS x 1.37", () => {
    expect(withFixed("USD", mixed).rows[0].costsCents).toBeCloseTo(
      30_000 + 20_000 / 1.37 + gps30,
      6,
    );
    expect(withFixed("USD", mixed).rows[0].costsCents).toBeCloseTo(45_584.84, 2);
    expect(withFixed("CAD", mixed).rows[0].costsCents).toBeCloseTo(
      30_000 * 1.37 + 20_000 + gps30 * 1.37,
      6,
    );
    expect(withFixed("CAD", mixed).rows[0].costsCents).toBeCloseTo(62_451.23, 2);
  });

  it("GPS is a USD amount: 30 days in CAD are 986.3014 x 1.37", () => {
    const only = withFixed("CAD", {
      bleachers: [{ ...bleacher("B1", 1, true), created_at: "2026-11-01T12:00:00.000Z" }],
      range: NOV,
    });
    expect(only.rows[0].costsCents).toBeCloseTo(gps30 * 1.37, 6);
    expect(only.rows[0].costsCents).toBeCloseTo(1_351.23, 2);
    const usd = withFixed("USD", {
      bleachers: [{ ...bleacher("B1", 1, true), created_at: "2026-11-01T12:00:00.000Z" }],
      range: NOV,
    });
    expect(usd.rows[0].costsCents).toBeCloseTo(gps30, 6);
  });

  it("E43: Profit, ROI and Margin: 443,915.16 USD or 608,163.77 CAD, 973.82% and 90.69% in both", () => {
    const usd = withFixed("USD", mixed).rows[0];
    const cad = withFixed("CAD", mixed).rows[0];
    expect(usd.profitCents).toBeCloseTo(443_915.16, 2);
    expect(cad.profitCents).toBeCloseTo(608_163.77, 2);
    expect(usd.roi).toBeCloseTo(973.82, 2);
    expect(usd.margin).toBeCloseTo(90.69, 2);
    expect(cad.roi).toBeCloseTo(usd.roi!, 9);
    expect(cad.margin).toBeCloseTo(usd.margin!, 9);
  });

  it("E44: a revenue of 100,000 USD and a cost of 100,000 USD are ROI 0 and Margin 0 in both", () => {
    const input = {
      bleachers: [bleacher("B1", 1)],
      earnings: [earning("B1", "2026-11-05", 100_000)],
      costs: [cost("B1", "2026-11-25", 100_000)],
      range: NOV,
    };
    for (const currency of ["USD", "CAD"] as const) {
      const row = withFixed(currency, input).rows[0];
      expect(row.profitCents).toBeCloseTo(0, 6);
      expect(row.roi).toBeCloseTo(0, 9);
      expect(row.margin).toBeCloseTo(0, 9);
    }
    expect(withFixed("CAD", input).rows[0].revenueCents).toBeCloseTo(137_000, 6);
  });

  it("the percents are the same in both currencies whatever the amounts and days", () => {
    const input = {
      bleachers: [bleacher("B1", 1)],
      earnings: [
        earning("B1", "2026-11-03", 12_345, "USD"),
        earning("B1", "2026-11-20", 99_999, "CAD"),
      ],
      costs: [cost("B1", "2026-11-05", 4_321, "CAD"), cost("B1", "2026-11-25", 777, "USD")],
      range: NOV,
    };
    const usd = withFixed("USD", input).rows[0];
    const cad = withFixed("CAD", input).rows[0];
    expect(cad.roi).toBeCloseTo(usd.roi!, 9);
    expect(cad.margin).toBeCloseTo(usd.margin!, 9);
    expect(cad.revenueCents / usd.revenueCents).toBeCloseTo(1.37, 9);
    expect(cad.costsCents / usd.costsCents).toBeCloseTo(1.37, 9);
  });

  it("a CAD amount is exact in the CAD view: no trip through USD", () => {
    const { rows } = withFixed("CAD", {
      bleachers: [bleacher("B1", 1)],
      earnings: [earning("B1", "2026-11-05", 137_001, "CAD")],
      range: NOV,
    });
    expect(rows[0].revenueCents).toBe(137_001);
  });

  it("a bleacher with nothing is a row of zeros in CAD too", () => {
    const { rows } = withFixed("CAD", { bleachers: [bleacher("B1", 12)], range: NOV });
    expect(rows[0]).toEqual({
      bleacherId: "B1",
      bleacherNumber: 12,
      revenueCents: 0,
      costsCents: 0,
      profitCents: 0,
      roi: null,
      margin: null,
    });
  });

  it("with the fixed rate nothing is a fallback, in either currency", () => {
    expect(withFixed("USD", mixed).fallbackCount).toBe(0);
    expect(withFixed("CAD", mixed).fallbackCount).toBe(0);
  });

  it("with no rate in the CAD view the USD amounts and the GPS are counted as converted with 1.37", () => {
    // Two USD amounts and the GPS of the one bleacher with a device: 3.
    const { fallbackCount, rows } = numbersOf({
      currency: "CAD",
      ...mixed,
    });
    expect(fallbackCount).toBe(3);
    expect(rows[0].revenueCents).toBeCloseTo(389_500 * 1.37 + 137_000, 6);
  });

  it("with no rate in the USD view only the CAD amounts are counted, GPS is not", () => {
    const { fallbackCount } = numbersOf({ currency: "USD", ...mixed });
    expect(fallbackCount).toBe(2);
  });

  it("does not count GPS as a fallback when the bleacher has none in the range", () => {
    const { fallbackCount } = numbersOf({
      currency: "CAD",
      bleachers: [{ ...bleacher("B1", 1, true), created_at: "2026-12-20T12:00:00.000Z" }],
      range: NOV,
    });
    expect(fallbackCount).toBe(0);
  });

  it("an inverted range gives zeros in CAD too, with no fallback counted", () => {
    const { rows, fallbackCount } = numbersOf({
      currency: "CAD",
      ...mixed,
      range: { from: "2026-11-30", to: "2026-11-01" },
    });
    expect(rows[0].revenueCents).toBe(0);
    expect(rows[0].costsCents).toBe(0);
    expect(fallbackCount).toBe(0);
  });
});
