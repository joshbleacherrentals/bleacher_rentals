import { describe, expect, it } from "vitest";
import {
  trackerCosts,
  type RoiCost,
  type RoiDriverRow,
  type RoiPayRangeRow,
  type RoiTrackerRow,
} from "./trackerCosts";

// docs/specs/accountant-roi-03-costs.md §1 (R8), §3 (E7, E8, E11, E12, E13), §4 and §5. The numbers
// are the spec's; the band edges and the rows that use the other units are worked out with a tool.

const tracker = (overrides: Partial<RoiTrackerRow> = {}): RoiTrackerRow => ({
  id: "T1",
  date: "2026-11-10",
  pay_cents: null,
  bleacher_uuid: "B-planned",
  actual_bleacher_uuid: null,
  driver_uuid: "D-km",
  distance_meters: 160_000,
  drive_minutes: 120,
  ...overrides,
});

const driver = (overrides: Partial<RoiDriverRow> = {}): RoiDriverRow => ({
  id: "D-km",
  pay_rate_cents: 530,
  pay_currency: "USD",
  pay_per_unit: "KM",
  ...overrides,
});

const band = (
  min: number | null,
  max: number | null,
  rate: number | null,
  overrides: Partial<RoiPayRangeRow> = {},
): RoiPayRangeRow => ({
  id: `R-${min}-${max}`,
  driver_uuid: "D-km",
  min_value: min,
  max_value: max,
  rate,
  ...overrides,
});

const sorted = (costs: RoiCost[]) =>
  costs.toSorted((a, b) => a.bleacherId.localeCompare(b.bleacherId) || a.day.localeCompare(b.day));

/** What the result costs in all: the same whether a trip that cannot be worked out is a 0 or a gap. */
const total = (costs: RoiCost[]) => costs.reduce((sum, c) => sum + c.cents, 0);

/** The one cost a single tracker gives. */
function one(
  t: Partial<RoiTrackerRow>,
  d: Partial<RoiDriverRow> = {},
  ranges: RoiPayRangeRow[] = [],
): RoiCost {
  const result = trackerCosts([tracker(t)], [driver(d)], ranges);
  expect(result).toHaveLength(1);
  return result[0];
}

describe("E7 (D9): the amount is worked out as the work tracker form does it", () => {
  it("KM: 160,000 m at 530 cents is 84,800 cents", () => {
    expect(one({}).cents).toBeCloseTo(84_800, 6);
  });

  it("KM with a band from 100 up at 3.50 dollars: 56,000", () => {
    const ranges = [band(100, null, 3.5)];
    expect(one({}, {}, ranges).cents).toBeCloseTo(56_000, 6);
  });

  it("MI: 160,000 m is 99.4196 miles, at 400 cents 39,767.86", () => {
    const cost = one({}, { id: "D-km", pay_per_unit: "MI", pay_rate_cents: 400 });
    expect(Math.round(cost.cents * 100) / 100).toBe(39_767.86);
    // Exact, not rounded to a cent.
    expect(cost.cents).toBeCloseTo(39_767.855145, 5);
  });

  it("MI with a band of 99 up to 100 miles at 5.00 dollars: 49,709.82", () => {
    const ranges = [band(99, 100, 5)];
    const cost = one({}, { pay_per_unit: "MI", pay_rate_cents: 400 }, ranges);
    expect(Math.round(cost.cents * 100) / 100).toBe(49_709.82);
  });

  it("HR: 120 minutes at 3,000 cents is 6,000", () => {
    const cost = one({ drive_minutes: 120 }, { pay_per_unit: "HR", pay_rate_cents: 3_000 });
    expect(cost.cents).toBeCloseTo(6_000, 6);
  });

  it("HR ignores the distance, and KM ignores the minutes", () => {
    const hr = one(
      { distance_meters: 999_999, drive_minutes: 120 },
      { pay_per_unit: "HR", pay_rate_cents: 3_000 },
    );
    expect(hr.cents).toBeCloseTo(6_000, 6);
    const km = one({ drive_minutes: 1 }, {});
    expect(km.cents).toBeCloseTo(84_800, 6);
  });

  it("a flat rate of 0 with a band that holds the trip uses the band: 160 km at 3.00 is 48,000", () => {
    const ranges = [band(0, null, 3)];
    expect(one({}, { pay_rate_cents: 0 }, ranges).cents).toBeCloseTo(48_000, 6);
  });

  it("a trip outside every band falls back to the flat rate", () => {
    // The only band is 200 km and up; the trip is 160 km.
    const ranges = [band(200, null, 3.5)];
    expect(one({}, {}, ranges).cents).toBeCloseTo(84_800, 6);
  });

  it("uses only the bands of its own driver", () => {
    const ranges = [band(100, null, 3.5, { driver_uuid: "D-other" })];
    expect(one({}, {}, ranges).cents).toBeCloseTo(84_800, 6);
  });
});

describe("E7: a band edge (minimum inclusive, maximum exclusive)", () => {
  // 0 up to 100 km at 5.00, 100 up to 200 km at 4.00, 200 km and up at 3.00; the flat rate is 530.
  const ranges = [band(0, 100, 5), band(100, 200, 4), band(200, null, 3)];
  const km = (meters: number) => one({ distance_meters: meters }, {}, ranges).cents;

  it("exactly the lower bound of a band uses that band: 100 km at 4.00 is 40,000", () => {
    expect(km(100_000)).toBeCloseTo(40_000, 6);
  });

  it("exactly the upper bound uses the next band: 200 km at 3.00 is 60,000", () => {
    expect(km(200_000)).toBeCloseTo(60_000, 6);
  });

  it("just under a bound stays in the band below", () => {
    expect(km(99_999)).toBeCloseTo(49_999.5, 6); // 99.999 km at 5.00
    expect(km(199_999)).toBeCloseTo(79_999.6, 6); // 199.999 km at 4.00
  });

  it("the open top band takes everything above it", () => {
    expect(km(250_000)).toBeCloseTo(75_000, 6);
  });

  it("HR: exactly 60 minutes is the second band; 59 minutes is the first", () => {
    const hr = [band(0, 1, 20), band(1, null, 30)];
    const hours = (minutes: number) =>
      one({ drive_minutes: minutes }, { pay_per_unit: "HR", pay_rate_cents: 0 }, hr).cents;
    expect(hours(60)).toBeCloseTo(3_000, 6);
    expect(hours(59)).toBeCloseTo(1_966.666667, 5);
  });
});

describe("E8 (D8): a tracker with an amount is taken as it is; one without is worked out", () => {
  it("pay_cents 30,000 costs 30,000 whatever the rate and the distance", () => {
    expect(one({ pay_cents: 30_000 }).cents).toBe(30_000);
    expect(one({ pay_cents: 30_000, distance_meters: null }).cents).toBe(30_000);
    expect(one({ pay_cents: 30_000 }, { pay_rate_cents: 0 }).cents).toBe(30_000);
    expect(one({ pay_cents: 30_000 }, { pay_per_unit: "XX" }).cents).toBe(30_000);
    // A band does not touch an amount that is there.
    expect(one({ pay_cents: 30_000 }, {}, [band(0, null, 9)]).cents).toBe(30_000);
  });

  it("pay_cents 0 or empty costs what E7 gives", () => {
    expect(one({ pay_cents: 0 }).cents).toBeCloseTo(84_800, 6);
    expect(one({ pay_cents: null }).cents).toBeCloseTo(84_800, 6);
  });

  it("with no distance a KM or MI driver costs 0; with no minutes an HR driver costs 0", () => {
    const none = (t: Partial<RoiTrackerRow>, d: Partial<RoiDriverRow>) =>
      total(trackerCosts([tracker(t)], [driver(d)], []));
    expect(none({ distance_meters: null }, { pay_per_unit: "KM" })).toBe(0);
    expect(none({ distance_meters: null }, { pay_per_unit: "MI" })).toBe(0);
    expect(none({ distance_meters: 0 }, { pay_per_unit: "KM" })).toBe(0);
    expect(none({ drive_minutes: null }, { pay_per_unit: "HR", pay_rate_cents: 3_000 })).toBe(0);
    expect(none({ drive_minutes: 0 }, { pay_per_unit: "HR", pay_rate_cents: 3_000 })).toBe(0);
  });

  it("a rate of 0 and no band costs 0, and so does an empty rate", () => {
    const cost = (d: Partial<RoiDriverRow>) => total(trackerCosts([tracker()], [driver(d)], []));
    expect(cost({ pay_rate_cents: 0 })).toBe(0);
    expect(cost({ pay_rate_cents: null })).toBe(0);
  });

  it("a rate of 0 and a band that does not hold the trip costs 0", () => {
    const ranges = [band(200, null, 3.5)];
    expect(total(trackerCosts([tracker()], [driver({ pay_rate_cents: 0 })], ranges))).toBe(0);
  });

  it("a unit other than KM, MI or HR makes the amount 0", () => {
    expect(total(trackerCosts([tracker()], [driver({ pay_per_unit: "XX" })], []))).toBe(0);
    expect(total(trackerCosts([tracker()], [driver({ pay_per_unit: null })], []))).toBe(0);
  });

  it("a trip that cannot be worked out still has the same bleacher, day and currency when it is listed", () => {
    const result = trackerCosts(
      [tracker({ distance_meters: null })],
      [driver({ pay_currency: "CAD" })],
      [],
    );
    for (const cost of result) {
      expect(cost).toEqual({
        bleacherId: "B-planned",
        day: "2026-11-10",
        currency: "CAD",
        cents: 0,
        kind: "tracker",
        sourceId: "T1",
      });
    }
  });

  it("a band with an empty minimum or an empty rate is ignored, as in the form", () => {
    // An empty rate is not a rate of 0: the flat 530 still pays.
    expect(one({}, {}, [band(0, null, null)]).cents).toBeCloseTo(84_800, 6);
    expect(one({}, {}, [band(null, null, 3.5)]).cents).toBeCloseTo(84_800, 6);
  });
});

describe("E11 (D7): the bleacher of a tracker", () => {
  it("is the one the driver confirmed when it differs from the planned one", () => {
    const cost = one({ bleacher_uuid: "B-planned", actual_bleacher_uuid: "B-actual" });
    expect(cost.bleacherId).toBe("B-actual");
  });

  it("is the planned one when the confirmed one is empty", () => {
    const cost = one({ bleacher_uuid: "B-planned", actual_bleacher_uuid: null });
    expect(cost.bleacherId).toBe("B-planned");
  });

  it("is the confirmed one when there is no planned one", () => {
    const cost = one({ bleacher_uuid: null, actual_bleacher_uuid: "B-actual" });
    expect(cost.bleacherId).toBe("B-actual");
  });
});

describe("spec 07 (R16): every cost says what it is and where it came from", () => {
  it("is a tracker cost, with the id of its tracker", () => {
    const cost = one({ id: "T-77", pay_cents: 30_000 });
    expect(cost.kind).toBe("tracker");
    expect(cost.sourceId).toBe("T-77");
  });

  it("a tracker whose amount is worked out has them too", () => {
    const cost = one({ id: "T-78", pay_cents: null });
    expect(cost).toMatchObject({ kind: "tracker", sourceId: "T-78" });
  });

  it("each of several trackers carries its own id", () => {
    const result = trackerCosts(
      [tracker({ id: "T-a", pay_cents: 100 }), tracker({ id: "T-b", pay_cents: 200 })],
      [driver()],
      [],
    );
    expect(result.map((c) => c.sourceId)).toEqual(["T-a", "T-b"]);
  });
});

describe("E12 (D6): the day of a tracker is its date", () => {
  it("is the date of the trip", () => {
    expect(one({ date: "2026-11-10" }).day).toBe("2026-11-10");
    expect(one({ date: "2026-02-28" }).day).toBe("2026-02-28");
  });
});

describe("E13: the currency is the driver's pay_currency", () => {
  it("a Canadian driver's tracker is in CAD and a US driver's in USD", () => {
    const result = trackerCosts(
      [
        tracker({ id: "T-ca", driver_uuid: "D-ca", bleacher_uuid: "B1" }),
        tracker({ id: "T-us", driver_uuid: "D-us", bleacher_uuid: "B2" }),
      ],
      [driver({ id: "D-ca", pay_currency: "CAD" }), driver({ id: "D-us", pay_currency: "USD" })],
      [],
    );
    const byBleacher = Object.fromEntries(sorted(result).map((c) => [c.bleacherId, c.currency]));
    expect(byBleacher).toEqual({ B1: "CAD", B2: "USD" });
  });

  it("is the amount of the driver's own currency, with no conversion", () => {
    // 50 km at 4.25 dollars is 21,250 cents, in CAD.
    const cost = one({ distance_meters: 50_000 }, { pay_currency: "CAD", pay_rate_cents: 425 });
    expect(cost.currency).toBe("CAD");
    expect(cost.cents).toBeCloseTo(21_250, 6);
  });
});

describe("what is skipped", () => {
  it("a tracker with no driver", () => {
    expect(trackerCosts([tracker({ driver_uuid: null })], [driver()], [])).toEqual([]);
  });

  it("a tracker whose driver is not in the list", () => {
    expect(trackerCosts([tracker({ driver_uuid: "D-missing" })], [driver()], [])).toEqual([]);
  });

  it("a tracker with no date", () => {
    expect(trackerCosts([tracker({ date: null })], [driver()], [])).toEqual([]);
    expect(trackerCosts([tracker({ date: "" })], [driver()], [])).toEqual([]);
  });

  it("a tracker with no bleacher, planned or confirmed", () => {
    const t = tracker({ bleacher_uuid: null, actual_bleacher_uuid: null });
    expect(trackerCosts([t], [driver()], [])).toEqual([]);
  });

  it.each(["EUR", "usd", "", null])("a driver whose currency is %j", (currency) => {
    expect(trackerCosts([tracker()], [driver({ pay_currency: currency })], [])).toEqual([]);
    // Even a tracker with an amount: its currency is unknown.
    expect(
      trackerCosts([tracker({ pay_cents: 30_000 })], [driver({ pay_currency: currency })], []),
    ).toEqual([]);
  });

  it("gives nothing for nothing", () => {
    expect(trackerCosts([], [], [])).toEqual([]);
    expect(trackerCosts([], [driver()], [band(0, null, 3)])).toEqual([]);
  });

  it("skips one tracker without losing the others", () => {
    const result = trackerCosts(
      [
        tracker({ id: "T1", bleacher_uuid: "B1", pay_cents: 100 }),
        tracker({ id: "T2", bleacher_uuid: "B2", date: null, pay_cents: 200 }),
        tracker({ id: "T3", bleacher_uuid: "B3", pay_cents: 300 }),
      ],
      [driver()],
      [],
    );
    expect(sorted(result).map((c) => [c.bleacherId, c.cents])).toEqual([
      ["B1", 100],
      ["B3", 300],
    ]);
  });
});

describe("several trackers", () => {
  it("each gives its own cost, on its own day", () => {
    const result = trackerCosts(
      [
        tracker({ id: "T1", bleacher_uuid: "B1", date: "2026-11-10", pay_cents: 30_000 }),
        tracker({ id: "T2", bleacher_uuid: "B1", date: "2026-11-12", pay_cents: 30_000 }),
        tracker({ id: "T3", bleacher_uuid: "B2", date: "2026-11-10", distance_meters: 160_000 }),
      ],
      [driver()],
      [],
    );
    expect(sorted(result)).toEqual([
      {
        bleacherId: "B1",
        day: "2026-11-10",
        currency: "USD",
        cents: 30_000,
        kind: "tracker",
        sourceId: "T1",
      },
      {
        bleacherId: "B1",
        day: "2026-11-12",
        currency: "USD",
        cents: 30_000,
        kind: "tracker",
        sourceId: "T2",
      },
      {
        bleacherId: "B2",
        day: "2026-11-10",
        currency: "USD",
        cents: expect.closeTo(84_800, 6),
        kind: "tracker",
        sourceId: "T3",
      },
    ]);
  });

  it("each driver is paid by its own rate, unit and bands", () => {
    const result = trackerCosts(
      [
        tracker({ id: "T1", bleacher_uuid: "B1", driver_uuid: "D-km" }),
        tracker({ id: "T2", bleacher_uuid: "B2", driver_uuid: "D-hr" }),
      ],
      [
        driver({ id: "D-km", pay_rate_cents: 530, pay_per_unit: "KM" }),
        driver({ id: "D-hr", pay_rate_cents: 3_000, pay_per_unit: "HR" }),
      ],
      [band(100, null, 3.5, { driver_uuid: "D-km" })],
    );
    expect(sorted(result).map((c) => [c.bleacherId, Math.round(c.cents)])).toEqual([
      ["B1", 56_000],
      ["B2", 6_000],
    ]);
  });

  it("never gives a negative cost", () => {
    const result = trackerCosts(
      [
        tracker({ id: "T1", pay_cents: -500 }),
        tracker({ id: "T2", pay_cents: null, distance_meters: -1_000 }),
      ],
      [driver()],
      [],
    );
    for (const cost of result) expect(cost.cents).toBeGreaterThanOrEqual(0);
  });

  it("does not change the rows it is given", () => {
    const trackers = Object.freeze([Object.freeze(tracker())]);
    const drivers = Object.freeze([Object.freeze(driver())]);
    const ranges = Object.freeze([Object.freeze(band(100, null, 3.5))]);
    expect(() => trackerCosts(trackers, drivers, ranges)).not.toThrow();
  });
});
