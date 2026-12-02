import { describe, expect, it } from "vitest";
import {
  GPS_CENTS_PER_YEAR,
  GPS_DAYS_PER_YEAR,
  gpsCents,
  gpsDays,
  gpsPeriod,
  type RoiBleacher,
  type RoiRange,
} from "./gpsCosts";

// docs/specs/accountant-roi-03-costs.md §1 (R10), §3 (E10) and §5. Every number below is E10 of the
// spec, or a day count worked out with a tool on 2026-12-01.

const TODAY = "2026-12-01";
const ALL_TIME: RoiRange = { from: null, to: null };

/** The bleacher of E10: a GPS tracker, created on 2026-10-30. */
const gpsBleacher: RoiBleacher = {
  id: "B1",
  bleacher_number: 1,
  linxup_device_id: "LX-1",
  created_at: "2026-10-30 15:00:00+00",
};

const bleacher = (overrides: Partial<RoiBleacher>): RoiBleacher => ({
  ...gpsBleacher,
  ...overrides,
});

describe("the constants", () => {
  it("are $120 a year over 365 days, in cents", () => {
    expect(GPS_CENTS_PER_YEAR).toBe(12_000);
    expect(GPS_DAYS_PER_YEAR).toBe(365);
  });
});

describe("E10: a bleacher created on 2026-10-30 with a GPS tracker, today 2026-12-01", () => {
  it("All time (no start): 33 days, 1,084.93 cents", () => {
    expect(gpsDays(gpsBleacher, ALL_TIME, TODAY)).toBe(33);
    expect(gpsCents(gpsBleacher, ALL_TIME, TODAY)).toBeCloseTo(1_084.93, 2);
  });

  it("This year (2026-01-01 to 2026-12-31): 33 days", () => {
    const range = { from: "2026-01-01", to: "2026-12-31" };
    expect(gpsDays(gpsBleacher, range, TODAY)).toBe(33);
    expect(gpsCents(gpsBleacher, range, TODAY)).toBeCloseTo(1_084.93, 2);
  });

  it("November: 30 days, 986.30 cents", () => {
    const range = { from: "2026-11-01", to: "2026-11-30" };
    expect(gpsDays(gpsBleacher, range, TODAY)).toBe(30);
    expect(gpsCents(gpsBleacher, range, TODAY)).toBeCloseTo(986.3, 2);
  });

  it("December: 1 day (today), 32.88 cents", () => {
    const range = { from: "2026-12-01", to: "2026-12-31" };
    expect(gpsDays(gpsBleacher, range, TODAY)).toBe(1);
    expect(gpsCents(gpsBleacher, range, TODAY)).toBeCloseTo(32.88, 2);
  });

  it("next year: 0", () => {
    const range = { from: "2027-01-01", to: "2027-12-31" };
    expect(gpsDays(gpsBleacher, range, TODAY)).toBe(0);
    expect(gpsCents(gpsBleacher, range, TODAY)).toBe(0);
  });

  it("a range that ends on 2026-10-29: 0", () => {
    const range = { from: null, to: "2026-10-29" };
    expect(gpsDays(gpsBleacher, range, TODAY)).toBe(0);
    expect(gpsCents(gpsBleacher, range, TODAY)).toBe(0);
  });

  it("a range of one day, today: 1 day", () => {
    const range = { from: TODAY, to: TODAY };
    expect(gpsDays(gpsBleacher, range, TODAY)).toBe(1);
  });

  it("a bleacher with no linxup_device_id: 0 days and 0 cents, always", () => {
    const none = bleacher({ linxup_device_id: null });
    expect(gpsDays(none, ALL_TIME, TODAY)).toBe(0);
    expect(gpsCents(none, ALL_TIME, TODAY)).toBe(0);
    const range = { from: "2026-11-01", to: "2026-11-30" };
    expect(gpsDays(none, range, TODAY)).toBe(0);
    expect(gpsCents(none, range, TODAY)).toBe(0);
  });

  it.each(["", " ", "   ", "\t\n"])("a blank linxup_device_id (%j): 0 days and 0 cents", (id) => {
    const blank = bleacher({ linxup_device_id: id });
    expect(gpsDays(blank, ALL_TIME, TODAY)).toBe(0);
    expect(gpsCents(blank, ALL_TIME, TODAY)).toBe(0);
  });

  it("an id with spaces around it still counts", () => {
    const padded = bleacher({ linxup_device_id: "  LX-1  " });
    expect(gpsDays(padded, ALL_TIME, TODAY)).toBe(33);
  });
});

describe("the days run from the later start to the earlier end, both ends included", () => {
  it("starts on the range start when the bleacher was created before it", () => {
    // Created 2026-10-30, range from 2026-11-15: 2026-11-15 to today 2026-12-01 is 17 days.
    const range = { from: "2026-11-15", to: null };
    expect(gpsDays(gpsBleacher, range, TODAY)).toBe(17);
  });

  it("starts on the creation day when the range starts before it", () => {
    const range = { from: "2026-01-01", to: null };
    expect(gpsDays(gpsBleacher, range, TODAY)).toBe(33);
  });

  it("ends on the range end when it is before today", () => {
    // 2026-10-30 to 2026-11-05 is 7 days.
    const range = { from: null, to: "2026-11-05" };
    expect(gpsDays(gpsBleacher, range, TODAY)).toBe(7);
  });

  it("ends today when the range ends later, or has no end", () => {
    expect(gpsDays(gpsBleacher, { from: null, to: "2099-12-31" }, TODAY)).toBe(33);
    expect(gpsDays(gpsBleacher, { from: null, to: null }, TODAY)).toBe(33);
  });

  it("a bleacher created today has one day", () => {
    const fresh = bleacher({ created_at: "2026-12-01T15:00:00.000Z" });
    expect(gpsDays(fresh, ALL_TIME, TODAY)).toBe(1);
  });

  it("counts calendar days across a clock change: 2026-03-07 to 2026-03-09 is 3 days", () => {
    // Toronto's clocks went forward on 2026-03-08, so that day has 23 hours.
    const range = { from: "2026-03-07", to: "2026-03-09" };
    const early = bleacher({ created_at: "2026-03-01 12:00:00+00" });
    expect(gpsDays(early, range, TODAY)).toBe(3);
    // A bleacher created later has no days in a range that ended before it was created.
    expect(gpsDays(gpsBleacher, range, TODAY)).toBe(0);
  });

  it("counts a leap day: 2028-02-28 to 2028-03-01 is 3 days", () => {
    const range = { from: "2028-02-28", to: "2028-03-01" };
    expect(gpsDays(gpsBleacher, range, "2028-06-01")).toBe(3);
    const early = bleacher({ created_at: "2020-01-01 12:00:00+00" });
    expect(gpsDays(early, range, "2028-06-01")).toBe(3);
  });
});

describe("the creation day is a Toronto day", () => {
  it("2026-10-31T02:00:00Z is still 2026-10-30 in Toronto: 33 days", () => {
    const late = bleacher({ created_at: "2026-10-31T02:00:00.000Z" });
    expect(gpsDays(late, ALL_TIME, TODAY)).toBe(33);
  });

  it("2026-10-30T12:00:00Z is 2026-10-30: 33 days", () => {
    const noon = bleacher({ created_at: "2026-10-30T12:00:00.000Z" });
    expect(gpsDays(noon, ALL_TIME, TODAY)).toBe(33);
  });

  it("2026-10-30T05:00:00Z is 2026-10-30 01:00 in Toronto: 33 days", () => {
    const early = bleacher({ created_at: "2026-10-30T05:00:00.000Z" });
    expect(gpsDays(early, ALL_TIME, TODAY)).toBe(33);
  });

  it("2026-10-30T03:00:00Z is 2026-10-29 23:00 in Toronto: 34 days", () => {
    const before = bleacher({ created_at: "2026-10-30T03:00:00.000Z" });
    expect(gpsDays(before, ALL_TIME, TODAY)).toBe(34);
  });
});

describe("boundaries", () => {
  it("a start after the end: 0 days and 0 cents", () => {
    const range = { from: "2026-12-01", to: "2026-11-01" };
    expect(gpsDays(gpsBleacher, range, TODAY)).toBe(0);
    expect(gpsCents(gpsBleacher, range, TODAY)).toBe(0);
  });

  it("today before the creation day: 0 days and 0 cents", () => {
    expect(gpsDays(gpsBleacher, ALL_TIME, "2026-10-01")).toBe(0);
    expect(gpsCents(gpsBleacher, ALL_TIME, "2026-10-01")).toBe(0);
    expect(gpsDays(gpsBleacher, { from: "2026-09-01", to: null }, "2026-10-01")).toBe(0);
  });

  it("today the day before the creation day: still 0", () => {
    expect(gpsDays(gpsBleacher, ALL_TIME, "2026-10-29")).toBe(0);
  });

  it("today the creation day: 1 day", () => {
    expect(gpsDays(gpsBleacher, ALL_TIME, "2026-10-30")).toBe(1);
  });

  it("a null created_at with an All time range: 0 days (there is no start)", () => {
    const unknown = bleacher({ created_at: null });
    expect(gpsDays(unknown, ALL_TIME, TODAY)).toBe(0);
    expect(gpsCents(unknown, ALL_TIME, TODAY)).toBe(0);
    expect(gpsDays(unknown, { from: null, to: "2026-11-30" }, TODAY)).toBe(0);
  });

  it("a null created_at with a bounded range: the range is used as it is", () => {
    const unknown = bleacher({ created_at: null });
    const november = { from: "2026-11-01", to: "2026-11-30" };
    expect(gpsDays(unknown, november, TODAY)).toBe(30);
    expect(gpsCents(unknown, november, TODAY)).toBeCloseTo(986.3, 2);
    // No end: it runs to today.
    expect(gpsDays(unknown, { from: "2026-11-01", to: null }, TODAY)).toBe(31);
  });

  it("an unreadable created_at is a missing one", () => {
    const garbage = bleacher({ created_at: "not a date" });
    expect(gpsDays(garbage, ALL_TIME, TODAY)).toBe(0);
    expect(gpsDays(garbage, { from: "2026-11-01", to: "2026-11-30" }, TODAY)).toBe(30);
  });

  it("an empty created_at is a missing one", () => {
    expect(gpsDays(bleacher({ created_at: "" }), ALL_TIME, TODAY)).toBe(0);
  });

  it("a range with a start after today and no end: 0", () => {
    expect(gpsDays(gpsBleacher, { from: "2026-12-15", to: null }, TODAY)).toBe(0);
  });

  it("the cost is exact, not rounded: 12000 / 365 cents a day", () => {
    expect(gpsCents(gpsBleacher, { from: TODAY, to: TODAY }, TODAY)).toBeCloseTo(
      32.876712328767,
      9,
    );
  });

  it("is never negative", () => {
    const ranges: RoiRange[] = [
      ALL_TIME,
      { from: "2026-12-01", to: "2026-11-01" },
      { from: "2027-01-01", to: null },
    ];
    for (const range of ranges) {
      expect(gpsCents(gpsBleacher, range, TODAY)).toBeGreaterThanOrEqual(0);
    }
  });
});

// docs/specs/accountant-roi-07-breakdown.md §2.1 and §5 (R16, D45): the first and the last day of the
// GPS days, and their count; `gpsDays` is worked out from it.
describe("gpsPeriod (D45)", () => {
  it("E10, November: from Nov 1 to Nov 30, 30 days (B5)", () => {
    const range = { from: "2026-11-01", to: "2026-11-30" };
    expect(gpsPeriod(gpsBleacher, range, TODAY)).toEqual({
      start: "2026-11-01",
      end: "2026-11-30",
      days: 30,
    });
  });

  it("E10, All time: from the creation day to today, 33 days", () => {
    expect(gpsPeriod(gpsBleacher, ALL_TIME, TODAY)).toEqual({
      start: "2026-10-30",
      end: "2026-12-01",
      days: 33,
    });
  });

  it("E10, December: the one day of today", () => {
    const range = { from: "2026-12-01", to: "2026-12-31" };
    expect(gpsPeriod(gpsBleacher, range, TODAY)).toEqual({
      start: "2026-12-01",
      end: "2026-12-01",
      days: 1,
    });
  });

  it("starts on the later of the range start and the creation day, and ends on the earlier of the range end and today", () => {
    expect(gpsPeriod(gpsBleacher, { from: "2026-01-01", to: "2099-12-31" }, TODAY)).toMatchObject({
      start: "2026-10-30",
      end: "2026-12-01",
    });
    expect(gpsPeriod(gpsBleacher, { from: "2026-11-15", to: "2026-11-20" }, TODAY)).toMatchObject({
      start: "2026-11-15",
      end: "2026-11-20",
      days: 6,
    });
  });

  it("is a Toronto day: 2026-10-30T03:00:00Z is Oct 29 in Toronto", () => {
    const before = bleacher({ created_at: "2026-10-30T03:00:00.000Z" });
    expect(gpsPeriod(before, ALL_TIME, TODAY)).toMatchObject({ start: "2026-10-29", days: 34 });
  });

  it("is null when there are no days: next year, a range that ends before the bleacher was created, a start after the end", () => {
    expect(gpsPeriod(gpsBleacher, { from: "2027-01-01", to: "2027-12-31" }, TODAY)).toBeNull();
    expect(gpsPeriod(gpsBleacher, { from: null, to: "2026-10-29" }, TODAY)).toBeNull();
    expect(gpsPeriod(gpsBleacher, { from: "2026-12-01", to: "2026-11-01" }, TODAY)).toBeNull();
  });

  it("is null for a bleacher with no device or a blank one, and for All time with no creation day", () => {
    expect(gpsPeriod(bleacher({ linxup_device_id: null }), ALL_TIME, TODAY)).toBeNull();
    expect(gpsPeriod(bleacher({ linxup_device_id: "  " }), ALL_TIME, TODAY)).toBeNull();
    expect(gpsPeriod(bleacher({ created_at: null }), ALL_TIME, TODAY)).toBeNull();
  });

  it("a null creation day with a bounded range takes the range as it is", () => {
    const unknown = bleacher({ created_at: null });
    expect(gpsPeriod(unknown, { from: "2026-11-01", to: "2026-11-30" }, TODAY)).toEqual({
      start: "2026-11-01",
      end: "2026-11-30",
      days: 30,
    });
  });

  it("gpsDays is its count, and gpsCents is 12,000 / 365 for each of them", () => {
    const ranges: RoiRange[] = [
      ALL_TIME,
      { from: "2026-11-01", to: "2026-11-30" },
      { from: "2026-12-01", to: "2026-12-31" },
      { from: "2027-01-01", to: null },
      { from: "2026-12-01", to: "2026-11-01" },
    ];
    for (const range of ranges) {
      const period = gpsPeriod(gpsBleacher, range, TODAY);
      expect(gpsDays(gpsBleacher, range, TODAY)).toBe(period?.days ?? 0);
      expect(gpsCents(gpsBleacher, range, TODAY)).toBeCloseTo(
        ((period?.days ?? 0) * 12_000) / 365,
        9,
      );
    }
  });
});
