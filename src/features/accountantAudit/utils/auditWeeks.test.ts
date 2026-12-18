import { describe, expect, it } from "vitest";
import { calculateFinancialTotals } from "@/features/workTrackers/util";
import {
  auditWeekAmounts,
  foldAuditWeeks,
  formatWeekLabel,
  weekBillNumber,
  weekWorkTrackersHref,
  type AuditWeekResultRow,
} from "./auditWeeks";

// docs/specs/accountant-audit-06-weeks-under-driver.md §2.2, §4 (D2, D4, D5, D6, D8, D10).

const raw = (over: Partial<AuditWeekResultRow> = {}): AuditWeekResultRow => ({
  group_id: "g1",
  driver_uuid: "d1",
  user_uuid: "u1",
  first_name: "Ann",
  last_name: "Lee",
  pay_currency: "CAD",
  tax_dec: 13,
  week_start: "2026-12-07",
  week_end: "2026-12-13",
  is_paid: 0,
  subtotal_cents: 186000,
  distance_meters: 1000,
  drive_minutes: 60,
  trip_count: 6,
  ...over,
});

describe("auditWeekAmounts (D5)", () => {
  it("adds the driver's tax rate to the subtotal", () => {
    expect(auditWeekAmounts(186000, 13)).toEqual({ taxCents: 24180, totalCents: 210180 });
  });
  it("rounds the tax to a cent", () => {
    // 15250 x 13% = 1982.5 -> 1983
    expect(auditWeekAmounts(15250, 13)).toEqual({ taxCents: 1983, totalCents: 17233 });
  });
  it("counts an empty or zero rate as no tax", () => {
    expect(auditWeekAmounts(5000, null)).toEqual({ taxCents: 0, totalCents: 5000 });
    expect(auditWeekAmounts(5000, 0)).toEqual({ taxCents: 0, totalCents: 5000 });
  });
  it("gives what the Work Tracker Group window gives (calculateFinancialTotals)", () => {
    for (const [cents, rate] of [
      [186000, 13],
      [15250, 13],
      [12345, 6.5],
      [99, 14],
      [0, 13],
    ] as const) {
      const theirs = calculateFinancialTotals({
        workTrackers: [{ workTracker: { pay_cents: cents } }],
        driverTax: rate,
      } as never);
      expect(auditWeekAmounts(cents, rate)).toEqual({
        taxCents: theirs.tax,
        totalCents: theirs.total,
      });
    }
  });
});

describe("the labels of a week (D8, D10)", () => {
  it("prints the Bill # as the Work Tracker Group window does", () => {
    expect(weekBillNumber("2026-12-07", "2026-12-13")).toBe("12/07-12/13");
  });
  it("prints the dates of the week with the year of the end", () => {
    expect(formatWeekLabel("2026-12-07", "2026-12-13")).toBe("Dec 07 - Dec 13, 2026");
    expect(formatWeekLabel("2026-12-28", "2027-01-03")).toBe("Dec 28 - Jan 03, 2027");
  });
  it("links to the Work Trackers page of the driver's user for the Monday", () => {
    expect(weekWorkTrackersHref("2026-12-07", "u1")).toBe("/work-trackers/2026-12-07/u1");
  });
});

describe("foldAuditWeeks", () => {
  it("turns one group into a driver row with one week", () => {
    expect(foldAuditWeeks([raw()])).toEqual([
      {
        driverUuid: "d1",
        firstName: "Ann",
        lastName: "Lee",
        payCurrency: "CAD",
        distanceMeters: 1000,
        driveMinutes: 60,
        tripCount: 6,
        subtotalCents: 186000,
        paidCents: 0,
        weeks: [
          {
            groupId: "g1",
            weekStart: "2026-12-07",
            weekEnd: "2026-12-13",
            billNumber: "12/07-12/13",
            tripCount: 6,
            subtotalCents: 186000,
            taxCents: 24180,
            totalCents: 210180,
            isPaid: false,
            workTrackersHref: "/work-trackers/2026-12-07/u1",
          },
        ],
      },
    ]);
  });
  it("adds the weeks of a driver and lists the newest first (D4, D8)", () => {
    const [row] = foldAuditWeeks([
      raw({ group_id: "g1", week_start: "2026-11-23", week_end: "2026-11-29", trip_count: 3 }),
      raw({ group_id: "g3", week_start: "2026-12-07", week_end: "2026-12-13", trip_count: 6 }),
      raw({ group_id: "g2", week_start: "2026-11-30", week_end: "2026-12-06", trip_count: 5 }),
    ]);
    expect(row.weeks.map((w) => w.groupId)).toEqual(["g3", "g2", "g1"]);
    expect(row.tripCount).toBe(14);
    expect(row.distanceMeters).toBe(3000);
    expect(row.driveMinutes).toBe(180);
    expect(row.subtotalCents).toBe(3 * 186000);
  });
  it("Paid adds only the subtotals of paid weeks, before tax (D6)", () => {
    const [row] = foldAuditWeeks([
      raw({
        group_id: "g1",
        week_start: "2026-11-23",
        week_end: "2026-11-29",
        is_paid: 1,
        subtotal_cents: 93000,
      }),
      raw({
        group_id: "g2",
        week_start: "2026-11-30",
        week_end: "2026-12-06",
        is_paid: 1,
        subtotal_cents: 152500,
      }),
      raw({
        group_id: "g3",
        week_start: "2026-12-07",
        week_end: "2026-12-13",
        is_paid: 0,
        subtotal_cents: 186000,
      }),
      raw({
        group_id: "g4",
        week_start: "2026-12-14",
        week_end: "2026-12-20",
        is_paid: null,
        subtotal_cents: 124000,
      }),
    ]);
    expect(row.paidCents).toBe(245500);
    expect(row.subtotalCents).toBe(555500);
    expect(row.weeks.map((w) => w.isPaid)).toEqual([false, false, true, true]);
  });
  it("keeps drivers apart, each with its own currency", () => {
    const rows = foldAuditWeeks([
      raw({ group_id: "g1", driver_uuid: "d1", pay_currency: "CAD" }),
      raw({ group_id: "g2", driver_uuid: "d2", pay_currency: "USD", first_name: "Bob" }),
      raw({ group_id: "g3", driver_uuid: "d3", pay_currency: null, first_name: "Cy" }),
    ]);
    expect(rows.map((r) => [r.driverUuid, r.payCurrency])).toEqual([
      ["d1", "CAD"],
      ["d2", "USD"],
      ["d3", "USD"],
    ]);
  });
  it("turns null sums into 0 and a null rate into no tax", () => {
    const [row] = foldAuditWeeks([
      raw({ subtotal_cents: null, distance_meters: null, drive_minutes: null, tax_dec: null }),
    ]);
    expect(row).toMatchObject({ distanceMeters: 0, driveMinutes: 0, subtotalCents: 0 });
    expect(row.weeks[0]).toMatchObject({ subtotalCents: 0, taxCents: 0, totalCents: 0 });
  });
  it("taxes each week by itself, with the driver's rate", () => {
    const [row] = foldAuditWeeks([
      raw({
        group_id: "g1",
        week_start: "2026-12-07",
        week_end: "2026-12-13",
        subtotal_cents: 15250,
      }),
      raw({
        group_id: "g2",
        week_start: "2026-12-14",
        week_end: "2026-12-20",
        subtotal_cents: 15250,
      }),
    ]);
    expect(row.weeks.map((w) => w.taxCents)).toEqual([1983, 1983]);
  });
  it("drops a group with no driver or no dates", () => {
    expect(
      foldAuditWeeks([
        raw({ driver_uuid: null }),
        raw({ week_start: null }),
        raw({ week_end: null }),
      ]),
    ).toEqual([]);
  });
  it("returns nothing for no rows", () => {
    expect(foldAuditWeeks([])).toEqual([]);
  });
});
