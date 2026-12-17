import { describe, expect, it } from "vitest";
import {
  bleacherEarningRows,
  toEarnings,
  type RevenueSources,
  type RoiEarningRow,
  type RoiEventRow,
} from "./bleacherEarnings";
import type { RoiLineRow } from "./eventPrices";
import { gpsCents, type RoiBleacher, type RoiRange } from "./gpsCosts";
import { repairCosts, type RoiRepairLineRow, type RoiRepairRow } from "./repairCosts";
import { costBreakdown, revenueBreakdown } from "./roiBreakdown";
import { roiCostLabels } from "./roiCostLabels";
import { FIXED_RATES } from "./roiCurrency";
import { roiNumbers } from "./roiNumbers";
import {
  trackerCosts,
  type RoiCost,
  type RoiDriverRow,
  type RoiPayRangeRow,
  type RoiTrackerRow,
} from "./trackerCosts";

// docs/specs/accountant-roi-07-breakdown.md §1 (R16 to R20), §2.1 and §3 (B5 to B10), and
// docs/specs/accountant-roi-08-revenue-by-event-start.md §2.5 (a Revenue row is an event, on its
// start date). Money in cents. The lists are checked against `roiNumbers` on the same data (R19).

const ALL_TIME: RoiRange = { from: null, to: null };
const TODAY = "2026-12-01";
const noRates = { rateFor: () => null };
const rateOn = (day: string, rate: number) => ({
  rateFor: (d: string) => (d === day ? rate : null),
});
const flatRate = (rate: number) => ({ rateFor: () => rate });

const T15 = "type-15-row";
const T10 = "type-10-row";
const T7 = "type-7-row";
const cadOffice = (e: RoiEventRow) => (e.sales_office_uuid === "office-ca" ? "CAD" : "USD");

// ---- revenue rows ------------------------------------------------------------------------------

function event(id: string, over: Partial<RoiEventRow> = {}): RoiEventRow {
  return {
    id,
    event_name: `Event ${id}`,
    event_start: "2031-03-03",
    address_state_province: null,
    sales_office_uuid: null,
    tax_percent: null,
    tax_amount_cents: null,
    contract_revenue_cents: null,
    ...over,
  };
}
const line = (
  eventUuid: string,
  type: string | null,
  quantity: number,
  valueCents: number,
): RoiLineRow => ({
  event_uuid: eventUuid,
  bleacher_type_uuid: type,
  quantity,
  value_cents: valueCents,
});
const assigned = (eventUuid: string, bleacher: string, type: string | null) => ({
  event_uuid: eventUuid,
  bleacher_uuid: bleacher,
  bleacher_type_uuid: type,
});
const sources = (parts: Partial<RevenueSources>): RevenueSources => ({
  events: [],
  lines: [],
  assigned: [],
  attachedCounts: [],
  ...parts,
});

const MAR_3 = "2031-03-03";
const APR_9 = "2031-04-09";
const MAY_2 = "2031-05-02";

/** The event of the request: 4,100 x 2, 3,100 x 5, 2,200 x 4, a 5% discount; a 15-row earns 3,895. */
const E1_LINES = [
  line("E1", T15, 2, 410_000),
  line("E1", T10, 5, 310_000),
  line("E1", T7, 4, 220_000),
  line("E1", null, 1, -162_500),
];

/** One bleacher, B15, on three events: 3,895 on Mar 3, 4,100 on Apr 9 and 1,000 on May 2. */
const threeEvents = () =>
  sources({
    events: [
      event("E1", { event_name: "Spring Fair", tax_percent: 8, event_start: MAR_3 }),
      event("E2", { event_name: "Summer Cup", event_start: APR_9 }),
      event("E3", { event_name: "Fall Classic", event_start: MAY_2 }),
    ],
    lines: [...E1_LINES, line("E2", T15, 1, 410_000), line("E3", T15, 1, 100_000)],
    assigned: [assigned("E1", "B15", T15), assigned("E2", "B15", T15), assigned("E3", "B15", T15)],
  });

const revenueOf = (
  src: RevenueSources,
  bleacherId: string,
  range: RoiRange = ALL_TIME,
  rates: { rateFor: (day: string) => number | null } = noRates,
  currencyOf: (e: RoiEventRow) => "USD" | "CAD" = cadOffice,
  shown: "USD" | "CAD" = "USD",
) =>
  revenueBreakdown({
    bleacherId,
    rows: bleacherEarningRows(src, currencyOf),
    range,
    rates,
    currency: shown,
  });

describe("revenueBreakdown: one row for each event, newest start first (D46, §2.5)", () => {
  it("All time: three events, May 2, Apr 9 and Mar 3, each with its full price, a total of $8,995.00", () => {
    const { lines, totalCents, hasFallback } = revenueOf(threeEvents(), "B15");
    expect(lines.map((l) => [l.day, l.eventName, l.currency])).toEqual([
      ["2031-05-02", "Fall Classic", "USD"],
      ["2031-04-09", "Summer Cup", "USD"],
      ["2031-03-03", "Spring Fair", "USD"],
    ]);
    expect(lines.map((l) => l.earnedCents)).toEqual([100_000, 410_000, 389_500]);
    expect(lines.map((l) => l.shownCents)).toEqual([100_000, 410_000, 389_500]);
    expect(totalCents).toBeCloseTo(899_500, 6);
    expect(hasFallback).toBe(false);
  });

  it("a row has the event's name, a key that is its event's id, no rate and no fallback for USD", () => {
    const { lines } = revenueOf(threeEvents(), "B15");
    expect(lines.map((l) => l.key)).toEqual(["E3", "E2", "E1"]);
    expect(lines.every((l) => l.usedFallback === false)).toBe(true);
  });

  it("a row has no payment: the payment is gone from the list", () => {
    const { lines } = revenueOf(threeEvents(), "B15");
    expect(Object.keys(lines[0]).sort()).toEqual(
      ["currency", "day", "earnedCents", "eventName", "key", "shownCents", "usedFallback"].sort(),
    );
  });

  it("in Apr 1 to Jun 30 the rows are May 2 and Apr 9, and the total is $5,100.00", () => {
    const range = { from: "2031-04-01", to: "2031-06-30" };
    const { lines, totalCents } = revenueOf(threeEvents(), "B15", range);
    expect(lines.map((l) => l.day)).toEqual(["2031-05-02", "2031-04-09"]);
    expect(totalCents).toBeCloseTo(510_000, 6);
  });

  it("an event is in the range by its start date, however far ahead, and not by anything paid", () => {
    const src = sources({
      events: [event("E-future", { event_start: "2027-03-01" })],
      lines: [line("E-future", T10, 1, 310_000)],
      assigned: [assigned("E-future", "B10", T10)],
    });
    expect(revenueOf(src, "B10", { from: "2026-01-01", to: "2026-12-31" }).lines).toEqual([]);
    expect(revenueOf(src, "B10", ALL_TIME).lines.map((l) => l.day)).toEqual(["2027-03-01"]);
    expect(
      revenueOf(src, "B10", { from: "2027-01-01", to: "2027-12-31" }).lines.map((l) => l.day),
    ).toEqual(["2027-03-01"]);
  });
});

describe("revenueBreakdown: CAD in separate columns (D36), the rate of the start day (D49)", () => {
  const cadSources = (start = MAR_3) =>
    sources({
      events: [
        event("E1", {
          event_name: "Spring Fair",
          tax_percent: 8,
          sales_office_uuid: "office-ca",
          event_start: start,
        }),
      ],
      lines: E1_LINES,
      assigned: [assigned("E1", "B15", T15)],
    });

  it("with a rate of the day: the earning in CAD, the rate, and the earning in USD", () => {
    const { lines, totalCents, hasFallback } = revenueOf(
      cadSources(),
      "B15",
      ALL_TIME,
      rateOn("2031-03-03", 0.74),
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      currency: "CAD",
      earnedCents: 389_500,
      usedFallback: false,
    });
    expect(lines[0].shownCents).toBeCloseTo(288_230, 6); // $2,882.30
    expect(totalCents).toBe(lines[0].shownCents);
    expect(hasFallback).toBe(false);
  });

  it("with no rate for the day: 0.7299 with the fixed rate, $2,843.07 and the note", () => {
    const { lines, totalCents, hasFallback } = revenueOf(cadSources(), "B15", ALL_TIME, noRates);
    expect(lines[0].usedFallback).toBe(true);
    expect(lines[0].shownCents).toBeCloseTo(284_306.57, 2); // $2,843.07
    expect(totalCents).toBe(lines[0].shownCents);
    expect(hasFallback).toBe(true);
  });

  it("asks the converter for the start date itself, with no time zone moving it, also in the future", () => {
    const asked: string[] = [];
    revenueOf(cadSources("2027-03-01"), "B15", ALL_TIME, {
      rateFor: (day) => {
        asked.push(day);
        return 0.7;
      },
    });
    expect(new Set(asked)).toEqual(new Set(["2027-03-01"]));
  });

  it("E36: a future day gets whatever rate the converter gives it, with no mark when it gives one", () => {
    // The converter gives a day after its newest rate the newest rate (D49).
    const { lines, hasFallback } = revenueOf(
      cadSources("2027-03-01"),
      "B15",
      ALL_TIME,
      flatRate(0.73),
    );
    expect(lines[0]).toMatchObject({ usedFallback: false });
    expect(hasFallback).toBe(false);
  });

  it("a zero CAD row has a rate too, and is marked when the rate is the fixed one", () => {
    // A 15-row on an event whose lines have none of its type: it earns $0.
    const src = sources({
      events: [event("E", { sales_office_uuid: "office-ca" })],
      lines: [line("E", T10, 1, 310_000)],
      assigned: [assigned("E", "B15", T15)],
    });
    const { lines, hasFallback } = revenueOf(src, "B15", ALL_TIME, noRates);
    expect(lines[0]).toMatchObject({ earnedCents: 0, shownCents: 0, usedFallback: true });
    expect(hasFallback).toBe(true);
  });

  it("a zero CAD row with a known rate has the rate and is not marked", () => {
    const src = sources({
      events: [event("E", { sales_office_uuid: "office-ca" })],
      lines: [line("E", T10, 1, 310_000)],
      assigned: [assigned("E", "B15", T15)],
    });
    const { lines, hasFallback } = revenueOf(src, "B15", ALL_TIME, flatRate(0.74));
    expect(lines[0]).toMatchObject({ earnedCents: 0, usedFallback: false });
    expect(hasFallback).toBe(false);
  });

  it("an event with no office, in a Canadian province, is a CAD row when the currency says so (D48)", () => {
    const src = sources({
      events: [event("E", { address_state_province: "Ontario" })],
      lines: [line("E", T10, 1, 100_000)],
      assigned: [assigned("E", "B10", T10)],
    });
    const byProvince = (e: RoiEventRow) => (e.address_state_province === "Ontario" ? "CAD" : "USD");
    const { lines } = revenueOf(src, "B10", ALL_TIME, flatRate(0.74), byProvince);
    expect(lines[0]).toMatchObject({ currency: "CAD", earnedCents: 100_000 });
    expect(lines[0].shownCents).toBeCloseTo(74_000, 6);
  });
});

describe("revenueBreakdown: a bleacher that earns nothing from an event (D35)", () => {
  // 10 Row x 2 at 3,100 and 7 Row x 1 at 2,200; one 15-row attached.
  const e6 = (start: string) =>
    sources({
      events: [event("E6", { event_start: start })],
      lines: [line("E6", T10, 2, 310_000), line("E6", T7, 1, 220_000)],
      assigned: [assigned("E6", "B15", T15)],
    });

  it("is a row of $0.00 on the start date, and the total is $0.00", () => {
    const { lines, totalCents } = revenueOf(e6(MAR_3), "B15");
    expect(lines.map((l) => [l.day, l.earnedCents, l.shownCents])).toEqual([[MAR_3, 0, 0]]);
    expect(totalCents).toBe(0);
  });

  it("a bleacher with no type has a row of $0.00 too", () => {
    const src = sources({
      events: [event("E")],
      lines: [line("E", T10, 1, 310_000)],
      assigned: [assigned("E", "B-untyped", null)],
    });
    expect(revenueOf(src, "B-untyped").lines.map((l) => l.earnedCents)).toEqual([0]);
  });

  it("an event with no start date is not a row at all", () => {
    const src = sources({
      events: [event("E", { event_start: null })],
      lines: [line("E", T10, 1, 310_000)],
      assigned: [assigned("E", "B10", T10)],
    });
    expect(revenueOf(src, "B10").lines).toEqual([]);
  });
});

describe("revenueBreakdown: the ends of the range (D32)", () => {
  const src = (days: string[]) =>
    sources({
      events: days.map((d, i) => event(`E${i}`, { event_start: d })),
      lines: days.map((_d, i) => line(`E${i}`, T10, 1, 100_000)),
      assigned: days.map((_d, i) => assigned(`E${i}`, "B10", T10)),
    });
  const range = { from: "2031-04-10", to: "2031-04-20" };

  it("an event starting on the first day and one on the last day are rows; one the day before is not", () => {
    const { lines } = revenueOf(
      src(["2031-04-09", "2031-04-10", "2031-04-20", "2031-04-21"]),
      "B10",
      range,
    );
    expect(lines.map((l) => l.day)).toEqual(["2031-04-20", "2031-04-10"]);
  });

  it("In All time every row of the bleacher is listed", () => {
    const { lines } = revenueOf(src(["1999-01-01", "2031-04-10", "2099-12-31"]), "B10");
    expect(lines).toHaveLength(3);
  });

  it("an empty end is no limit", () => {
    const from = revenueOf(src(["2031-04-09", "2031-04-10", "2099-12-31"]), "B10", {
      from: "2031-04-10",
      to: null,
    });
    expect(from.lines.map((l) => l.day)).toEqual(["2099-12-31", "2031-04-10"]);
    const to = revenueOf(src(["1999-01-01", "2031-04-10", "2031-04-11"]), "B10", {
      from: null,
      to: "2031-04-10",
    });
    expect(to.lines.map((l) => l.day)).toEqual(["2031-04-10", "1999-01-01"]);
  });

  it("a range whose start is after its end lists nothing", () => {
    expect(
      revenueOf(src(["2031-04-10"]), "B10", { from: "2031-04-20", to: "2031-04-01" }).lines,
    ).toEqual([]);
  });
});

describe("revenueBreakdown: the order (R18)", () => {
  const two = (nameA: string | null, nameB: string | null, startB = MAR_3) =>
    sources({
      events: [
        event("Ea", { event_name: nameA }),
        event("Eb", { event_name: nameB, event_start: startB }),
      ],
      lines: [line("Ea", T10, 1, 100_000), line("Eb", T10, 1, 100_000)],
      assigned: [assigned("Ea", "B10", T10), assigned("Eb", "B10", T10)],
    });

  it("two events on one day: the event whose name is first in the alphabet is first", () => {
    expect(revenueOf(two("Beta Cup", "Alpha Fair"), "B10").lines.map((l) => l.eventName)).toEqual([
      "Alpha Fair",
      "Beta Cup",
    ]);
    expect(revenueOf(two("Alpha Fair", "Beta Cup"), "B10").lines.map((l) => l.eventName)).toEqual([
      "Alpha Fair",
      "Beta Cup",
    ]);
  });

  it("the same name on the same day: the event decides, by its id", () => {
    const { lines } = revenueOf(two("Same", "Same"), "B10");
    expect(lines.map((l) => l.key)).toEqual(["Ea", "Eb"]);
  });

  it("an earlier day is after a later day, whatever the names", () => {
    expect(revenueOf(two("Alpha", "Beta", APR_9), "B10").lines.map((l) => l.eventName)).toEqual([
      "Beta",
      "Alpha",
    ]);
  });
});

describe("revenueBreakdown: names, bleachers and keys", () => {
  it("an event with no name, or a blank one, is Untitled event", () => {
    const src = (name: string | null) =>
      sources({
        events: [event("E", { event_name: name })],
        lines: [line("E", T10, 1, 100_000)],
        assigned: [assigned("E", "B10", T10)],
      });
    expect(revenueOf(src(null), "B10").lines[0].eventName).toBe("Untitled event");
    expect(revenueOf(src("  "), "B10").lines[0].eventName).toBe("Untitled event");
  });

  it("lists the events of the bleacher it is asked for and no other", () => {
    const src = sources({
      events: [event("E")],
      lines: [line("E", T10, 1, 100_000), line("E", T7, 1, 100_000)],
      assigned: [assigned("E", "B10", T10), assigned("E", "B7", T7)],
    });
    expect(revenueOf(src, "B10").lines).toHaveLength(1);
    expect(revenueOf(src, "B7").lines).toHaveLength(1);
    expect(revenueOf(src, "B-other").lines).toEqual([]);
  });

  it("the same event is in the list of each of its bleachers, each with its own earning", () => {
    const src = sources({
      events: [event("E")],
      lines: [line("E", T10, 1, 100_000), line("E", T7, 1, 300_000)],
      assigned: [assigned("E", "B10", T10), assigned("E", "B7", T7)],
    });
    expect(revenueOf(src, "B10").lines[0].earnedCents).toBe(100_000);
    expect(revenueOf(src, "B7").lines[0].earnedCents).toBe(300_000);
  });

  it("keys are unique within a bleacher", () => {
    const { lines } = revenueOf(threeEvents(), "B15");
    expect(new Set(lines.map((l) => l.key)).size).toBe(lines.length);
  });

  it("a bleacher listed twice in one event is one row", () => {
    const src = sources({
      events: [event("E")],
      lines: [line("E", T10, 1, 100_000)],
      assigned: [assigned("E", "B10", T10), assigned("E", "B10", T10)],
    });
    expect(revenueOf(src, "B10").lines).toHaveLength(1);
  });

  it("the total of an empty list is 0 and hasFallback is false", () => {
    expect(revenueOf(sources({}), "B1")).toEqual({
      lines: [],
      totalCents: 0,
      hasFallback: false,
    });
  });

  it("does not change the rows it is given", () => {
    const rows = bleacherEarningRows(threeEvents(), cadOffice);
    const before = JSON.stringify(rows);
    revenueBreakdown({
      bleacherId: "B15",
      rows,
      range: ALL_TIME,
      rates: noRates,
      currency: "USD",
    });
    expect(JSON.stringify(rows)).toBe(before);
  });
});

// ---- cost rows ---------------------------------------------------------------------------------

const bleacher = (over: Partial<RoiBleacher> = {}): RoiBleacher => ({
  id: "B1",
  bleacher_number: 1,
  linxup_device_id: null,
  created_at: "2026-10-30 15:00:00+00",
  ...over,
});
const gpsBleacher = bleacher({ linxup_device_id: "LX-1" });
const NOV: RoiRange = { from: "2026-11-01", to: "2026-11-30" };

const tracker = (over: Partial<RoiTrackerRow> = {}): RoiTrackerRow => ({
  id: "T1",
  date: "2026-11-10",
  pay_cents: 30_000,
  bleacher_uuid: "B1",
  actual_bleacher_uuid: null,
  driver_uuid: "D1",
  distance_meters: null,
  drive_minutes: null,
  ...over,
});
const driver = (over: Partial<RoiDriverRow> = {}): RoiDriverRow => ({
  id: "D1",
  pay_rate_cents: 350,
  pay_currency: "USD",
  pay_per_unit: "KM",
  ...over,
});
const repair = (over: Partial<RoiRepairRow> = {}): RoiRepairRow => ({
  id: "R1",
  event_start: "2026-11-20",
  currency: "USD",
  event_name: "Brake repair",
  vendor_uuid: "V1",
  ...over,
});
const service = (over: Partial<RoiRepairLineRow> = {}): RoiRepairLineRow => ({
  maintenance_event_uuid: "R1",
  bleacher_uuid: "B1",
  labor_cents: 10_000,
  parts_cents: 8_000,
  tax_cents: 1_300,
  freight_cents: 700,
  credit_card_fee_cents: 0,
  ...over,
});

type CostCase = {
  trackers?: RoiTrackerRow[];
  drivers?: RoiDriverRow[];
  ranges?: RoiPayRangeRow[];
  repairs?: RoiRepairRow[];
  services?: RoiRepairLineRow[];
  driverNames?: { id: string; first_name: string | null; last_name: string | null }[];
  vendors?: { id: string; display_name: string | null }[];
};

/** The costs and the labels, made the way the data hook makes them. */
function costInputs(c: CostCase) {
  const trackers = c.trackers ?? [];
  const drivers = c.drivers ?? [driver()];
  const repairs = c.repairs ?? [];
  const costs = [
    ...trackerCosts(trackers, drivers, c.ranges ?? []),
    ...repairCosts(repairs, c.services ?? []),
  ];
  const labels = roiCostLabels({
    trackers,
    drivers: c.driverNames ?? [{ id: "D1", first_name: "Ada", last_name: "Lovelace" }],
    repairs,
    vendors: c.vendors ?? [{ id: "V1", display_name: "Acme Welding" }],
  });
  return { costs, labels };
}

function costsOf(
  c: CostCase,
  options: {
    bleacher?: RoiBleacher;
    range?: RoiRange;
    today?: string;
    rates?: { rateFor: (day: string) => number | null };
    currency?: "USD" | "CAD";
  } = {},
) {
  const { costs, labels } = costInputs(c);
  return costBreakdown({
    currency: options.currency ?? "USD",
    bleacher: options.bleacher ?? bleacher(),
    costs,
    labels,
    range: options.range ?? ALL_TIME,
    today: options.today ?? TODAY,
    rates: options.rates ?? noRates,
  });
}

describe("costBreakdown: B5, one list in the order of the days, GPS last (D34, D38, D40, D45)", () => {
  // Today 2026-12-01, a bleacher created on Oct 30 with a GPS device, the range November.
  const b5: CostCase = {
    trackers: [
      // Nov 25: nothing to work out it from (E7/D10), costs $0.00.
      tracker({ id: "T-nov25", date: "2026-11-25", pay_cents: null, distance_meters: null }),
      // Nov 22: 160 km at $3.50 (E7): a band of 100 km and up.
      tracker({ id: "T-nov22", date: "2026-11-22", pay_cents: null, distance_meters: 160_000 }),
      // Nov 18: pay_cents 30,000.
      tracker({ id: "T-nov18", date: "2026-11-18", pay_cents: 30_000 }),
    ],
    drivers: [driver({ pay_rate_cents: 530 })],
    ranges: [{ id: "R", driver_uuid: "D1", min_value: 100, max_value: null, rate: 3.5 }],
    repairs: [repair({ id: "R-nov20", event_start: "2026-11-20" })],
    services: [service({ maintenance_event_uuid: "R-nov20" })],
  };
  const result = () => costsOf(b5, { bleacher: gpsBleacher, range: NOV });

  it("the rows are the Nov 25 tracker at $0.00, Nov 22 at $560.00, the Nov 20 repair at $200.00, Nov 18 at $300.00, then GPS at $9.86", () => {
    const { lines } = result();
    expect(lines.map((l) => [l.kind, l.day])).toEqual([
      ["tracker", "2026-11-25"],
      ["tracker", "2026-11-22"],
      ["repair", "2026-11-20"],
      ["tracker", "2026-11-18"],
      ["gps", null],
    ]);
    expect(lines[0].shownCents).toBe(0);
    expect(lines[1].shownCents).toBeCloseTo(56_000, 6);
    expect(lines[2].shownCents).toBe(20_000);
    expect(lines[3].shownCents).toBe(30_000);
    expect(lines[4].shownCents).toBeCloseTo(986.3, 2);
  });

  it("the total is $1,069.86", () => {
    expect(result().totalCents).toBeCloseTo(106_986.3, 2);
  });

  it("the descriptions are the driver's name, the repair's name and vendor, and the days of GPS", () => {
    expect(result().lines.map((l) => l.description)).toEqual([
      "Ada Lovelace",
      "Ada Lovelace",
      "Brake repair · Acme Welding",
      "Ada Lovelace",
      "GPS · 30 days",
    ]);
  });

  it("the GPS row has its period, no day, USD, no rate, and the days times 12,000 / 365", () => {
    const gps = result().lines.at(-1)!;
    expect(gps).toMatchObject({
      key: "gps",
      kind: "gps",
      day: null,
      period: { start: "2026-11-01", end: "2026-11-30" },
      currency: "USD",
      usedFallback: false,
    });
    expect(gps.amountCents).toBe(gps.shownCents);
    expect(gps.shownCents).toBe(gpsCents(gpsBleacher, NOV, TODAY));
  });

  it("a row of a tracker or a repair has no period, and a key that is its id", () => {
    const { lines } = result();
    expect(lines.slice(0, 4).every((l) => l.period === null)).toBe(true);
    expect(lines.map((l) => l.key)).toEqual(["T-nov25", "T-nov22", "R-nov20", "T-nov18", "gps"]);
  });

  it("GPS for one day is 1 day, not 1 days", () => {
    const { lines } = costsOf({}, { bleacher: gpsBleacher, range: { from: TODAY, to: TODAY } });
    expect(lines.map((l) => l.description)).toEqual(["GPS · 1 day"]);
  });
});

describe("costBreakdown: B6, a repair is one row (D44)", () => {
  it("two services of one repair on this bleacher are one row of $150.00", () => {
    const { lines, totalCents } = costsOf({
      repairs: [repair({ id: "R1" })],
      services: [
        service({ labor_cents: 10_000, parts_cents: 0, tax_cents: 0, freight_cents: 0 }),
        service({ labor_cents: 5_000, parts_cents: 0, tax_cents: 0, freight_cents: 0 }),
      ],
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      kind: "repair",
      key: "R1",
      amountCents: 15_000,
      shownCents: 15_000,
    });
    expect(totalCents).toBe(15_000);
  });

  it("the credit card fee is in the row and in the total of a repair (spec E1)", () => {
    const { lines, totalCents } = costsOf({
      repairs: [repair({ id: "R1" })],
      services: [service({ credit_card_fee_cents: 580 }), service({ credit_card_fee_cents: 0 })],
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ amountCents: 20_580 + 20_000, shownCents: 20_580 + 20_000 });
    expect(totalCents).toBe(40_580);
  });

  it("a repair with one service here and one on another bleacher is a row of the first service only", () => {
    const input = {
      repairs: [repair({ id: "R1" })],
      services: [
        service({
          bleacher_uuid: "B1",
          labor_cents: 10_000,
          parts_cents: 0,
          tax_cents: 0,
          freight_cents: 0,
        }),
        service({
          bleacher_uuid: "B2",
          labor_cents: 7_000,
          parts_cents: 0,
          tax_cents: 0,
          freight_cents: 0,
        }),
      ],
    };
    expect(
      costsOf(input, { bleacher: bleacher({ id: "B1" }) }).lines.map((l) => l.shownCents),
    ).toEqual([10_000]);
    expect(
      costsOf(input, { bleacher: bleacher({ id: "B2" }) }).lines.map((l) => l.shownCents),
    ).toEqual([7_000]);
  });

  it("two repairs are two rows", () => {
    const { lines } = costsOf({
      repairs: [
        repair({ id: "R1", event_start: "2026-11-03" }),
        repair({ id: "R2", event_start: "2026-11-05" }),
      ],
      services: [
        service({ maintenance_event_uuid: "R1" }),
        service({ maintenance_event_uuid: "R2" }),
      ],
    });
    expect(lines.map((l) => l.key)).toEqual(["R2", "R1"]);
  });

  it("a CAD repair's row adds its services in their own currency and converts the sum", () => {
    const { lines } = costsOf(
      {
        repairs: [repair({ id: "R1", currency: "CAD" })],
        services: [
          service({ labor_cents: 10_000, parts_cents: 0, tax_cents: 0, freight_cents: 0 }),
          service({ labor_cents: 5_000, parts_cents: 0, tax_cents: 0, freight_cents: 0 }),
        ],
      },
      { rates: flatRate(0.74) },
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ currency: "CAD", amountCents: 15_000 });
    expect(lines[0].shownCents).toBeCloseTo(11_100, 6);
  });
});

describe("costBreakdown: B7, CAD pay (R17)", () => {
  it("a tracker paid C$137.00 with no rate: C$137.00, 0.7299 with the fixed rate, $100.00", () => {
    const { lines, hasFallback, totalCents } = costsOf({
      trackers: [tracker({ pay_cents: 13_700 })],
      drivers: [driver({ pay_currency: "CAD" })],
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      currency: "CAD",
      amountCents: 13_700,
      usedFallback: true,
      shownCents: 10_000,
    });
    expect(hasFallback).toBe(true);
    expect(totalCents).toBe(10_000);
  });

  it("with the rate of the day: the rate is not marked and there is no note", () => {
    const { lines, hasFallback } = costsOf(
      {
        trackers: [tracker({ pay_cents: 13_700, date: "2026-11-10" })],
        drivers: [driver({ pay_currency: "CAD" })],
      },
      { rates: rateOn("2026-11-10", 0.74) },
    );
    expect(lines[0]).toMatchObject({ usedFallback: false });
    expect(lines[0].shownCents).toBeCloseTo(10_138, 6);
    expect(hasFallback).toBe(false);
  });

  it("a CAD tracker that cost $0 is a row too, and is marked when the fixed rate was used", () => {
    const { lines, hasFallback } = costsOf({
      trackers: [tracker({ pay_cents: null, distance_meters: null })],
      drivers: [driver({ pay_currency: "CAD" })],
    });
    expect(lines[0]).toMatchObject({ amountCents: 0, shownCents: 0, usedFallback: true });
    expect(hasFallback).toBe(true);
  });

  it("a USD row has no rate", () => {
    const { lines } = costsOf({ trackers: [tracker()] });
    expect(lines[0]).toMatchObject({ currency: "USD", usedFallback: false });
  });
});

describe("costBreakdown: B8 and D45, nothing and GPS only", () => {
  it("a bleacher with no tracker, no repair and no GPS device has no row", () => {
    expect(costsOf({})).toEqual({ lines: [], totalCents: 0, hasFallback: false });
  });

  it("a bleacher with a device and nothing else has the GPS row only", () => {
    const { lines } = costsOf({}, { bleacher: gpsBleacher, range: NOV });
    expect(lines.map((l) => l.kind)).toEqual(["gps"]);
  });

  it("a range that ends before the bleacher was created has no GPS row", () => {
    const { lines, totalCents } = costsOf(
      {},
      { bleacher: gpsBleacher, range: { from: null, to: "2026-10-29" } },
    );
    expect(lines).toEqual([]);
    expect(totalCents).toBe(0);
  });

  it("a bleacher with no device has no GPS row, whatever the range", () => {
    expect(costsOf({}, { bleacher: bleacher(), range: ALL_TIME }).lines).toEqual([]);
  });

  it("a range that starts after today has no GPS row", () => {
    expect(
      costsOf({}, { bleacher: gpsBleacher, range: { from: "2027-01-01", to: null } }).lines,
    ).toEqual([]);
  });
});

describe("costBreakdown: B9, the ends of the range", () => {
  const input = (days: string[]): CostCase => ({
    trackers: days.map((d, i) => tracker({ id: `T${i}`, date: d })),
  });
  const range = { from: "2026-11-10", to: "2026-11-20" };

  it("a tracker on the first day and one on the last day are rows; one the day before is not", () => {
    const { lines } = costsOf(input(["2026-11-09", "2026-11-10", "2026-11-20", "2026-11-21"]), {
      range,
    });
    expect(lines.map((l) => l.day)).toEqual(["2026-11-20", "2026-11-10"]);
  });

  it("In All time every row of the bleacher is listed", () => {
    expect(costsOf(input(["1999-01-01", "2026-11-10", "2099-12-31"])).lines).toHaveLength(3);
  });

  it("a repair is in the range by its start day", () => {
    const { lines } = costsOf(
      { repairs: [repair({ id: "R1", event_start: "2026-11-21" })], services: [service()] },
      { range },
    );
    expect(lines).toEqual([]);
  });
});

describe("costBreakdown: B10 and R18, the order", () => {
  it("a tracker and a repair on the same day: the tracker is first", () => {
    const { lines } = costsOf({
      trackers: [tracker({ id: "T1", date: "2026-11-10" })],
      repairs: [repair({ id: "R1", event_start: "2026-11-10" })],
      services: [service()],
    });
    expect(lines.map((l) => l.kind)).toEqual(["tracker", "repair"]);
  });

  it("the same kind on the same day: the description decides, then the id", () => {
    const { lines } = costsOf({
      trackers: [
        tracker({ id: "T-b", driver_uuid: "D1", date: "2026-11-10" }),
        tracker({ id: "T-a", driver_uuid: "D2", date: "2026-11-10" }),
        tracker({ id: "T-c", driver_uuid: "D1", date: "2026-11-10" }),
      ],
      drivers: [driver({ id: "D1" }), driver({ id: "D2" })],
      driverNames: [
        { id: "D1", first_name: "Zed", last_name: "Zimmer" },
        { id: "D2", first_name: "Amy", last_name: "Adams" },
      ],
    });
    // Amy Adams first; the two of Zed Zimmer by their ids.
    expect(lines.map((l) => l.key)).toEqual(["T-a", "T-b", "T-c"]);
  });

  it("an earlier day is after a later day, and GPS is after every day", () => {
    const { lines } = costsOf(
      {
        trackers: [
          tracker({ id: "T-early", date: "2026-11-02" }),
          tracker({ id: "T-late", date: "2026-11-28" }),
        ],
      },
      { bleacher: gpsBleacher, range: NOV },
    );
    expect(lines.map((l) => l.key)).toEqual(["T-late", "T-early", "gps"]);
  });
});

describe("costBreakdown: what is not a row (R20)", () => {
  it("lists the costs of the bleacher it is asked for and no other", () => {
    const input: CostCase = {
      trackers: [
        tracker({ id: "T1", bleacher_uuid: "B1" }),
        tracker({ id: "T2", bleacher_uuid: "B2" }),
        tracker({ id: "T3", bleacher_uuid: "B1", actual_bleacher_uuid: "B2" }),
      ],
    };
    expect(costsOf(input, { bleacher: bleacher({ id: "B1" }) }).lines.map((l) => l.key)).toEqual([
      "T1",
    ]);
    expect(
      costsOf(input, { bleacher: bleacher({ id: "B2" }) })
        .lines.map((l) => l.key)
        .sort(),
    ).toEqual(["T2", "T3"]);
  });

  it("a tracker with no driver, or whose driver is paid in another currency, is not a row (D43)", () => {
    const { lines } = costsOf({
      trackers: [
        tracker({ id: "T-none", driver_uuid: null }),
        tracker({ id: "T-eur", driver_uuid: "D-eur" }),
        tracker({ id: "T-ok" }),
      ],
      drivers: [driver(), driver({ id: "D-eur", pay_currency: "EUR" })],
    });
    expect(lines.map((l) => l.key)).toEqual(["T-ok"]);
  });

  it("a tracker or repair the labels do not know still has a description", () => {
    const { costs } = costInputs({
      trackers: [tracker()],
      repairs: [repair()],
      services: [service()],
    });
    const { lines } = costBreakdown({
      bleacher: bleacher(),
      costs,
      labels: new Map(),
      range: ALL_TIME,
      today: TODAY,
      rates: noRates,
      currency: "USD",
    });
    expect(lines.map((l) => l.description).sort()).toEqual(["Repair", "Unknown driver"]);
  });

  it("does not change the lists it is given", () => {
    const { costs, labels } = costInputs({
      trackers: [tracker()],
      repairs: [repair()],
      services: [service()],
    });
    const before = JSON.stringify(costs);
    costBreakdown({
      bleacher: bleacher(),
      costs,
      labels,
      range: ALL_TIME,
      today: TODAY,
      rates: noRates,
      currency: "USD",
    });
    expect(JSON.stringify(costs)).toBe(before);
  });
});

// ---- R19: the total is the number of the cell --------------------------------------------------

describe("R19: the total of a list is the number of the cell, to the last float digit", () => {
  type Case = {
    name: string;
    revenue?: { sources: RevenueSources; currencyOf?: (e: RoiEventRow) => "USD" | "CAD" };
    cost?: CostCase;
    bleacher: RoiBleacher;
    range: RoiRange;
    rates: { rateFor: (day: string) => number | null };
  };

  // Four CAD events on four days: the float sum of their amounts depends on the order it is added in.
  const cadStarts = ["2031-03-03", "2031-04-09", "2031-05-02", "2031-06-01"];
  const cadEvents = sources({
    events: cadStarts.map((start, i) =>
      event(`C${i}`, { sales_office_uuid: "office-ca", tax_percent: 13, event_start: start }),
    ),
    lines: cadStarts.flatMap((_start, i) => [
      line(`C${i}`, T10, 3, 123_457),
      line(`C${i}`, null, 1, -3_333),
    ]),
    assigned: cadStarts.map((_start, i) => assigned(`C${i}`, "B1", T10)),
  });
  const noLines = sources({
    events: [event("E", { contract_revenue_cents: 3_070_000, tax_amount_cents: 247_000 })],
    assigned: [assigned("E", "B1", T10), assigned("E", "B2", T7), assigned("E", "B3", null)],
    attachedCounts: [{ event_uuid: "E", attached_count: 4 }],
  });

  const cases: Case[] = [
    {
      name: "three events, All time",
      revenue: { sources: threeEvents() },
      bleacher: bleacher({ id: "B15" }),
      range: ALL_TIME,
      rates: noRates,
    },
    {
      name: "three events, Apr 1 to Jun 30",
      revenue: { sources: threeEvents() },
      bleacher: bleacher({ id: "B15" }),
      range: { from: "2031-04-01", to: "2031-06-30" },
      rates: noRates,
    },
    {
      name: "CAD events with a rate",
      revenue: { sources: cadEvents, currencyOf: cadOffice },
      bleacher: bleacher({ id: "B1" }),
      range: ALL_TIME,
      rates: flatRate(0.7312345),
    },
    {
      name: "CAD events with the fixed rate",
      revenue: { sources: cadEvents, currencyOf: cadOffice },
      bleacher: bleacher({ id: "B1" }),
      range: ALL_TIME,
      rates: noRates,
    },
    {
      name: "CAD events with a rate on some days only",
      revenue: { sources: cadEvents, currencyOf: cadOffice },
      bleacher: bleacher({ id: "B1" }),
      range: ALL_TIME,
      rates: { rateFor: (day) => (day >= "2031-04-01" ? 0.7312345 : null) },
    },
    {
      name: "an event with no line items",
      revenue: { sources: noLines },
      bleacher: bleacher({ id: "B1" }),
      range: ALL_TIME,
      rates: noRates,
    },
    {
      name: "a bleacher that earns nothing",
      revenue: {
        sources: sources({
          events: [event("E6")],
          lines: [line("E6", T10, 2, 310_000), line("E6", T7, 1, 220_000)],
          assigned: [assigned("E6", "B15", T15)],
        }),
      },
      bleacher: bleacher({ id: "B15" }),
      range: ALL_TIME,
      rates: noRates,
    },
    {
      name: "B5 costs, with GPS",
      cost: {
        trackers: [
          tracker({ id: "a", date: "2026-11-25", pay_cents: null }),
          tracker({ id: "b", date: "2026-11-22", pay_cents: null, distance_meters: 160_000 }),
          tracker({ id: "c", date: "2026-11-18", pay_cents: 30_000 }),
        ],
        drivers: [driver({ pay_rate_cents: 530 })],
        ranges: [{ id: "R", driver_uuid: "D1", min_value: 100, max_value: null, rate: 3.5 }],
        repairs: [repair({ id: "R-nov20" })],
        services: [service({ maintenance_event_uuid: "R-nov20" })],
      },
      bleacher: gpsBleacher,
      range: NOV,
      rates: noRates,
    },
    {
      name: "B6 a repair of two services in CAD, with a rate that does not add up exactly",
      cost: {
        repairs: [repair({ id: "R1", currency: "CAD" })],
        services: [
          service({ labor_cents: 33_333, parts_cents: 0, tax_cents: 0, freight_cents: 0 }),
          service({ labor_cents: 11_111, parts_cents: 0, tax_cents: 0, freight_cents: 0 }),
          service({ labor_cents: 7_777, parts_cents: 1, tax_cents: 0, freight_cents: 0 }),
        ],
        trackers: [
          tracker({ id: "t1", pay_cents: 12_345, date: "2026-11-02" }),
          tracker({ id: "t2", pay_cents: 6_789, date: "2026-11-03" }),
        ],
        drivers: [driver({ pay_currency: "CAD" })],
      },
      bleacher: gpsBleacher,
      range: ALL_TIME,
      rates: flatRate(0.7312345),
    },
    {
      // Found by search: at this rate the float sum of these four amounts is not the same when it is
      // added from the other end (82885.430575 and 82885.43057499999), and the rows of the list are
      // shown from the other end, so a total summed from the rows on the screen would differ.
      name: "four CAD trackers whose sum depends on the order it is added in",
      cost: {
        trackers: [
          tracker({ id: "t1", pay_cents: 2_836, date: "2026-11-02" }),
          tracker({ id: "t2", pay_cents: 2_489, date: "2026-11-03" }),
          tracker({ id: "t3", pay_cents: 49_884, date: "2026-11-04" }),
          tracker({ id: "t4", pay_cents: 58_141, date: "2026-11-05" }),
        ],
        drivers: [driver({ pay_currency: "CAD" })],
      },
      bleacher: bleacher(),
      range: ALL_TIME,
      rates: flatRate(0.7312345),
    },
    {
      // 103 / 1.37 is 75.18248175182481 and 103 times 1 / 1.37 is 75.18248175182482: the table divides.
      name: "a CAD tracker of C$1.03 with the fixed rate is divided by 1.37, not multiplied by its inverse",
      cost: { trackers: [tracker({ pay_cents: 103 })], drivers: [driver({ pay_currency: "CAD" })] },
      bleacher: bleacher(),
      range: ALL_TIME,
      rates: noRates,
    },
    {
      name: "a CAD earning of C$1.03 with the fixed rate is divided by 1.37 too",
      revenue: {
        sources: sources({
          events: [event("E", { sales_office_uuid: "office-ca" })],
          lines: [line("E", T10, 1, 103)],
          assigned: [assigned("E", "B10", T10)],
        }),
        currencyOf: cadOffice,
      },
      bleacher: bleacher({ id: "B10" }),
      range: ALL_TIME,
      rates: noRates,
    },
    {
      name: "B7 CAD pay with the fixed rate",
      cost: {
        trackers: [tracker({ pay_cents: 13_700 })],
        drivers: [driver({ pay_currency: "CAD" })],
      },
      bleacher: bleacher(),
      range: ALL_TIME,
      rates: noRates,
    },
    { name: "B8 nothing", bleacher: bleacher(), range: ALL_TIME, rates: noRates },
    {
      name: "B8 GPS only",
      bleacher: gpsBleacher,
      range: NOV,
      rates: noRates,
    },
  ];

  it.each(cases.flatMap((c) => (["USD", "CAD"] as const).map((currency) => ({ ...c, currency }))))(
    "$name, shown in $currency",
    ({ revenue, cost, bleacher: b, range, rates, currency }) => {
      const rows: RoiEarningRow[] = revenue
        ? bleacherEarningRows(revenue.sources, revenue.currencyOf ?? cadOffice)
        : [];
      const { costs, labels } = costInputs(cost ?? {});

      const numbers = roiNumbers({
        bleachers: [b],
        earnings: toEarnings(rows),
        costs,
        range,
        today: TODAY,
        rates,
        currency,
      });
      const row = numbers.rows[0];

      const revenueList = revenueBreakdown({ bleacherId: b.id, rows, range, rates, currency });
      const costList = costBreakdown({
        bleacher: b,
        costs,
        labels,
        range,
        today: TODAY,
        rates,
        currency,
      });

      // Exactly equal, not close: the same sums in the same order.
      expect(revenueList.totalCents).toBe(row.revenueCents);
      expect(costList.totalCents).toBe(row.costsCents);
      // The rows shown add up to it, within float dust.
      expect(revenueList.lines.reduce((sum, l) => sum + l.shownCents, 0)).toBeCloseTo(
        row.revenueCents,
        6,
      );
      expect(costList.lines.reduce((sum, l) => sum + l.shownCents, 0)).toBeCloseTo(
        row.costsCents,
        6,
      );
    },
  );

  it("the number a cell shows is the total of the list rounded to dollars", () => {
    const rows = bleacherEarningRows(
      sources({
        events: [event("E1", { tax_percent: 8 })],
        lines: E1_LINES,
        assigned: [assigned("E1", "B15", T15)],
      }),
      cadOffice,
    );
    const numbers = roiNumbers({
      bleachers: [bleacher({ id: "B15" })],
      earnings: toEarnings(rows),
      costs: [],
      range: ALL_TIME,
      today: TODAY,
      rates: noRates,
      currency: "USD",
    });
    const list = revenueBreakdown({
      bleacherId: "B15",
      rows,
      range: ALL_TIME,
      rates: noRates,
      currency: "USD",
    });
    expect(Math.round(list.totalCents / 100)).toBe(Math.round(numbers.rows[0].revenueCents / 100));
    expect(Math.round(list.totalCents / 100)).toBe(3_895);
  });

  it("the cell of B5 is $1,070 and the list adds up to $1,069.86", () => {
    const { costs, labels } = costInputs({
      trackers: [
        tracker({ id: "a", date: "2026-11-25", pay_cents: null }),
        tracker({ id: "b", date: "2026-11-22", pay_cents: null, distance_meters: 160_000 }),
        tracker({ id: "c", date: "2026-11-18", pay_cents: 30_000 }),
      ],
      drivers: [driver({ pay_rate_cents: 530 })],
      ranges: [{ id: "R", driver_uuid: "D1", min_value: 100, max_value: null, rate: 3.5 }],
      repairs: [repair({ id: "R-nov20" })],
      services: [service({ maintenance_event_uuid: "R-nov20" })],
    });
    const list = costBreakdown({
      bleacher: gpsBleacher,
      costs,
      labels,
      range: NOV,
      today: TODAY,
      rates: noRates,
      currency: "USD",
    });
    expect(Math.round(list.totalCents)).toBe(106_986);
    expect(Math.round(list.totalCents / 100)).toBe(1_070);
  });
});

// docs/specs/accountant-roi-09-currency-switch.md §2.1, §2.4 and §3 (E48, E49): the lists in the shown
// currency, at the fixed rate. A row keeps its own amount, and the last amount is in the shown one.
describe("revenueBreakdown and costBreakdown in the shown currency (spec 09)", () => {
  // E48: a USD event of 389,500 and a CAD event of 137,000, on one date, one bleacher.
  const twoEvents = () =>
    sources({
      events: [
        event("E-usd", { event_name: "Event A" }),
        event("E-cad", { event_name: "Event B", sales_office_uuid: "office-ca" }),
      ],
      lines: [line("E-usd", T15, 1, 389_500), line("E-cad", T15, 1, 137_000)],
      assigned: [assigned("E-usd", "B15", T15), assigned("E-cad", "B15", T15)],
    });
  const revenueIn = (shown: "USD" | "CAD") =>
    revenueOf(twoEvents(), "B15", ALL_TIME, FIXED_RATES, cadOffice, shown);

  it("E48: in CAD the USD event is 533,615, the CAD event stays 137,000, the total 670,615", () => {
    const { lines, totalCents, hasFallback } = revenueIn("CAD");
    expect(lines.map((l) => [l.key, l.currency, l.earnedCents])).toEqual([
      ["E-usd", "USD", 389_500],
      ["E-cad", "CAD", 137_000],
    ]);
    expect(lines[0].shownCents).toBeCloseTo(533_615, 6);
    expect(lines[1].shownCents).toBe(137_000);
    expect(totalCents).toBeCloseTo(670_615, 6);
    expect(hasFallback).toBe(false);
  });

  it("E48: in USD the CAD event is 100,000, the USD event stays 389,500, the total 489,500", () => {
    const { lines, totalCents } = revenueIn("USD");
    expect(lines[0].shownCents).toBe(389_500);
    expect(lines[1].shownCents).toBeCloseTo(100_000, 6);
    expect(totalCents).toBeCloseTo(489_500, 6);
  });

  it("a row has no rate: the Rate column is gone, in either currency", () => {
    for (const shown of ["USD", "CAD"] as const) {
      for (const line of revenueIn(shown).lines) expect("rate" in line).toBe(false);
    }
  });

  it("the rate of the day is not asked: the same amount on two days is the same", () => {
    const src = sources({
      events: [
        event("E1", { event_start: "2031-03-03" }),
        event("E2", { event_start: "2031-09-09" }),
      ],
      lines: [line("E1", T15, 1, 100_000), line("E2", T15, 1, 100_000)],
      assigned: [assigned("E1", "B15", T15), assigned("E2", "B15", T15)],
    });
    const { lines } = revenueOf(src, "B15", ALL_TIME, FIXED_RATES, cadOffice, "CAD");
    expect(lines[0].shownCents).toBe(lines[1].shownCents);
  });

  it("costs: a USD tracker is 41,100 in CAD, a CAD repair keeps its 20,000", () => {
    const input: CostCase = {
      trackers: [tracker({ id: "T1", pay_cents: 30_000, date: "2026-11-06" })],
      repairs: [repair({ id: "R1", currency: "CAD", event_start: "2026-11-07" })],
      services: [service({ labor_cents: 20_000, parts_cents: 0, tax_cents: 0, freight_cents: 0 })],
    };
    const { lines, totalCents } = costsOf(input, {
      rates: FIXED_RATES,
      currency: "CAD",
      range: NOV,
    });
    const byKey = Object.fromEntries(lines.map((l) => [l.key, l]));
    expect(byKey.T1).toMatchObject({ currency: "USD", amountCents: 30_000 });
    expect(byKey.T1.shownCents).toBeCloseTo(41_100, 6);
    expect(byKey.R1).toMatchObject({ currency: "CAD", amountCents: 20_000, shownCents: 20_000 });
    expect(totalCents).toBeCloseTo(61_100, 6);
  });

  it("E49: the GPS row is a USD amount: 986.30 in USD, and 1,351.23 in CAD with its own amount kept", () => {
    const gps30 = (12_000 / 365) * 30;
    const usd = costsOf({}, { bleacher: gpsBleacher, range: NOV, rates: FIXED_RATES }).lines;
    const cad = costsOf(
      {},
      { bleacher: gpsBleacher, range: NOV, rates: FIXED_RATES, currency: "CAD" },
    ).lines;
    expect(usd).toHaveLength(1);
    expect(usd[0].shownCents).toBeCloseTo(gps30, 6);
    expect(cad).toHaveLength(1);
    expect(cad[0]).toMatchObject({ kind: "gps", currency: "USD" });
    expect(cad[0].amountCents).toBeCloseTo(gps30, 6);
    expect(cad[0].shownCents).toBeCloseTo(1_351.23, 2);
  });

  it("a cost row has no rate either", () => {
    const { lines } = costsOf(
      { trackers: [tracker()] },
      { bleacher: gpsBleacher, range: NOV, rates: FIXED_RATES, currency: "CAD" },
    );
    for (const line of lines) expect("rate" in line).toBe(false);
  });

  it("the total of a CAD list is the number of the cell in CAD, with GPS in it", () => {
    const { costs, labels } = costInputs({ trackers: [tracker({ pay_cents: 30_000 })] });
    const list = costBreakdown({
      bleacher: gpsBleacher,
      costs,
      labels,
      range: NOV,
      today: TODAY,
      rates: FIXED_RATES,
      currency: "CAD",
    });
    const numbers = roiNumbers({
      bleachers: [gpsBleacher],
      earnings: [],
      costs,
      range: NOV,
      today: TODAY,
      rates: FIXED_RATES,
      currency: "CAD",
    });
    expect(list.totalCents).toBe(numbers.rows[0].costsCents);
  });
});
