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
import type { RoiPaymentRow } from "./paymentShares";
import { repairCosts, type RoiRepairLineRow, type RoiRepairRow } from "./repairCosts";
import { costBreakdown, revenueBreakdown } from "./roiBreakdown";
import { roiCostLabels } from "./roiCostLabels";
import { roiNumbers } from "./roiNumbers";
import {
  trackerCosts,
  type RoiCost,
  type RoiDriverRow,
  type RoiPayRangeRow,
  type RoiTrackerRow,
} from "./trackerCosts";

// docs/specs/accountant-roi-07-breakdown.md §1 (R14 to R20), §2.1 and §3 (B1 to B10). Money in
// cents. The lists are checked against `roiNumbers` on the same data (R19).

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
function payment(
  id: string,
  eventUuid: string,
  amountCents: number,
  paidAt: string,
  over: Partial<RoiPaymentRow> = {},
): RoiPaymentRow {
  return {
    id,
    event_uuid: eventUuid,
    installment_id: null,
    amount_cents: amountCents,
    currency: "USD",
    status: "succeeded",
    paid_at: paidAt,
    created_at: paidAt,
    deleted_at: null,
    ...over,
  };
}
const sources = (parts: Partial<RevenueSources>): RevenueSources => ({
  events: [],
  lines: [],
  assigned: [],
  payments: [],
  attachedCounts: [],
  ...parts,
});

const MAR_3 = "2031-03-03T17:00:00.000Z";
const APR_9 = "2031-04-09T17:00:00.000Z";
const MAY_2 = "2031-05-02T17:00:00.000Z";
const JUN_1 = "2031-06-01T17:00:00.000Z";

/** The event of B1 and B2: 4,100 x 2, 3,100 x 5, 2,200 x 4, a 5% discount, 8% tax; total 33,345. */
const E1_LINES = [
  line("E1", T15, 2, 410_000),
  line("E1", T10, 5, 310_000),
  line("E1", T7, 4, 220_000),
  line("E1", null, 1, -162_500),
];
const b1Sources = (extraPayments: RoiPaymentRow[] = []) =>
  sources({
    events: [event("E1", { event_name: "Spring Fair", tax_percent: 8 })],
    lines: E1_LINES,
    assigned: [assigned("E1", "B15", T15)],
    payments: [
      payment("p1", "E1", 1_667_250, MAR_3),
      payment("p2", "E1", 1_667_250, APR_9),
      payment("p3", "E1", 100_000, MAY_2),
      ...extraPayments,
    ],
  });

const revenueOf = (
  src: RevenueSources,
  bleacherId: string,
  range: RoiRange = ALL_TIME,
  rates: { rateFor: (day: string) => number | null } = noRates,
  currencyOf: (e: RoiEventRow) => "USD" | "CAD" = cadOffice,
) => revenueBreakdown({ bleacherId, rows: bleacherEarningRows(src, currencyOf), range, rates });

describe("revenueBreakdown: B1, one row for each payment, newest first", () => {
  it("All time: May 2 earned $0.00, Apr 9 and Mar 3 earned $1,947.50, the total is $3,895.00", () => {
    const { lines, totalUsdCents, hasFallback } = revenueOf(b1Sources(), "B15");
    expect(lines.map((l) => [l.day, l.paymentCents, l.currency])).toEqual([
      ["2031-05-02", 100_000, "USD"],
      ["2031-04-09", 1_667_250, "USD"],
      ["2031-03-03", 1_667_250, "USD"],
    ]);
    expect(lines[0].earnedCents).toBe(0);
    expect(lines[0].usdCents).toBe(0);
    expect(lines[1].earnedCents).toBeCloseTo(194_750, 6);
    expect(lines[1].usdCents).toBeCloseTo(194_750, 6);
    expect(lines[2].usdCents).toBeCloseTo(194_750, 6);
    expect(totalUsdCents).toBeCloseTo(389_500, 6);
    expect(hasFallback).toBe(false);
  });

  it("a row has the event's name, a key that is its payment's id, no rate and no fallback for USD", () => {
    const { lines } = revenueOf(b1Sources(), "B15");
    expect(lines.map((l) => l.key)).toEqual(["p3", "p2", "p1"]);
    expect(lines.every((l) => l.eventName === "Spring Fair")).toBe(true);
    expect(lines.every((l) => l.rate === null && l.usedFallback === false)).toBe(true);
  });

  it("in Apr 1 to Jun 30 the rows are May 2 and Apr 9, and the total is $1,947.50", () => {
    const range = { from: "2031-04-01", to: "2031-06-30" };
    const { lines, totalUsdCents } = revenueOf(b1Sources(), "B15", range);
    expect(lines.map((l) => l.day)).toEqual(["2031-05-02", "2031-04-09"]);
    expect(totalUsdCents).toBeCloseTo(194_750, 6);
  });
});

describe("revenueBreakdown: B2, a refund", () => {
  it("a row of -$5,000.00 payment, earned -$467.24, and the All time total $3,427.76", () => {
    const { lines, totalUsdCents } = revenueOf(
      b1Sources([payment("p4", "E1", -500_000, JUN_1)]),
      "B15",
    );
    expect(lines[0]).toMatchObject({ day: "2031-06-01", paymentCents: -500_000 });
    expect(lines[0].earnedCents).toBeCloseTo(-46_723.65, 2);
    expect(lines[0].usdCents).toBeCloseTo(-46_723.65, 2);
    expect(totalUsdCents).toBeCloseTo(342_776.35, 2);
  });
});

describe("revenueBreakdown: B3, CAD in separate columns (D36)", () => {
  const cadSources = (day = "2031-03-03T17:00:00.000Z") =>
    sources({
      events: [
        event("E1", { event_name: "Spring Fair", tax_percent: 8, sales_office_uuid: "office-ca" }),
      ],
      lines: E1_LINES,
      assigned: [assigned("E1", "B15", T15)],
      payments: [payment("p1", "E1", 1_667_250, day, { currency: "CAD" })],
    });

  it("with a rate of the day: the payment and the earning in CAD, the rate, and the earning in USD", () => {
    const { lines, totalUsdCents, hasFallback } = revenueOf(
      cadSources(),
      "B15",
      ALL_TIME,
      rateOn("2031-03-03", 0.74),
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      currency: "CAD",
      paymentCents: 1_667_250,
      rate: 0.74,
      usedFallback: false,
    });
    expect(lines[0].earnedCents).toBeCloseTo(194_750, 6);
    expect(lines[0].usdCents).toBeCloseTo(144_115, 6); // $1,441.15
    expect(totalUsdCents).toBe(lines[0].usdCents);
    expect(hasFallback).toBe(false);
  });

  it("with no rate for the day: 0.7299 with the fixed rate, $1,421.53 and the note", () => {
    const { lines, totalUsdCents, hasFallback } = revenueOf(cadSources(), "B15", ALL_TIME, noRates);
    expect(lines[0].rate).toBeCloseTo(0.729927, 6);
    expect(lines[0].usedFallback).toBe(true);
    expect(lines[0].usdCents).toBeCloseTo(142_153.28, 2); // $1,421.53
    expect(totalUsdCents).toBe(lines[0].usdCents);
    expect(hasFallback).toBe(true);
  });

  it("asks the converter for the Toronto day of the payment", () => {
    const asked: string[] = [];
    revenueOf(cadSources("2031-11-10T03:00:00.000Z"), "B15", ALL_TIME, {
      rateFor: (day) => {
        asked.push(day);
        return 0.7;
      },
    });
    expect(new Set(asked)).toEqual(new Set(["2031-11-09"]));
  });

  it("a zero CAD row has a rate too, and is marked when the rate is the fixed one", () => {
    // The event is paid in full by the first payment, the second earns $0.
    const src = sources({
      events: [event("E", { sales_office_uuid: "office-ca" })],
      lines: [line("E", T10, 1, 310_000)],
      assigned: [assigned("E", "B10", T10)],
      payments: [
        payment("p1", "E", 310_000, MAR_3, { currency: "CAD" }),
        payment("p2", "E", 5_000, APR_9, { currency: "CAD" }),
      ],
    });
    const { lines, hasFallback } = revenueOf(src, "B10", ALL_TIME, rateOn("2031-03-03", 0.74));
    const zero = lines[0];
    expect(zero).toMatchObject({
      paymentCents: 5_000,
      earnedCents: 0,
      usdCents: 0,
      usedFallback: true,
    });
    expect(zero.rate).toBeCloseTo(0.729927, 6);
    expect(lines[1]).toMatchObject({ rate: 0.74, usedFallback: false });
    expect(hasFallback).toBe(true);
  });

  it("a zero CAD row with a known rate has the rate and is not marked", () => {
    const src = sources({
      events: [event("E", { sales_office_uuid: "office-ca" })],
      lines: [line("E", T10, 1, 310_000)],
      assigned: [assigned("E", "B10", T10)],
      payments: [
        payment("p1", "E", 310_000, MAR_3, { currency: "CAD" }),
        payment("p2", "E", 5_000, APR_9, { currency: "CAD" }),
      ],
    });
    const { lines, hasFallback } = revenueOf(src, "B10", ALL_TIME, flatRate(0.74));
    expect(lines[0]).toMatchObject({ earnedCents: 0, rate: 0.74, usedFallback: false });
    expect(hasFallback).toBe(false);
  });
});

describe("revenueBreakdown: B4, a bleacher that earns nothing (D35, D37)", () => {
  // E6: 10 Row x 2 at 3,100 and 7 Row x 1 at 2,200; one 15-row attached; paid in full by two payments.
  const e6 = (payments: RoiPaymentRow[]) =>
    sources({
      events: [event("E6")],
      lines: [line("E6", T10, 2, 310_000), line("E6", T7, 1, 220_000)],
      assigned: [assigned("E6", "B15", T15)],
      payments,
    });

  it("two rows with the payments and $0.00 each, and a total of $0.00", () => {
    const { lines, totalUsdCents } = revenueOf(
      e6([payment("p1", "E6", 420_000, MAR_3), payment("p2", "E6", 420_000, APR_9)]),
      "B15",
    );
    expect(lines.map((l) => [l.paymentCents, l.earnedCents, l.usdCents])).toEqual([
      [420_000, 0, 0],
      [420_000, 0, 0],
    ]);
    expect(totalUsdCents).toBe(0);
  });

  it("a payment that was deleted, is not succeeded or is in the other currency is not a row", () => {
    const { lines } = revenueOf(
      e6([
        payment("ok", "E6", 840_000, MAR_3),
        payment("deleted", "E6", 1_000, APR_9, { deleted_at: "2031-04-10T00:00:00.000Z" }),
        payment("pending", "E6", 1_000, APR_9, { status: "pending" }),
        payment("cad", "E6", 1_000, APR_9, { currency: "CAD" }),
      ]),
      "B15",
    );
    expect(lines.map((l) => l.key)).toEqual(["ok"]);
  });
});

describe("revenueBreakdown: B9, the ends of the range (D32)", () => {
  const src = (days: string[]) =>
    sources({
      events: [event("E")],
      lines: [line("E", T10, 1, 1_000_000)],
      assigned: [assigned("E", "B10", T10)],
      payments: days.map((d, i) => payment(`p${i}`, "E", 100_000, `${d}T17:00:00.000Z`)),
    });
  const range = { from: "2031-04-10", to: "2031-04-20" };

  it("a payment on the first day and one on the last day are rows; one the day before is not", () => {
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

describe("revenueBreakdown: B10 and R18, the order", () => {
  const two = (nameA: string | null, nameB: string | null) =>
    sources({
      events: [event("Ea", { event_name: nameA }), event("Eb", { event_name: nameB })],
      lines: [line("Ea", T10, 1, 100_000), line("Eb", T10, 1, 100_000)],
      assigned: [assigned("Ea", "B10", T10), assigned("Eb", "B10", T10)],
      payments: [payment("pa", "Ea", 50_000, MAR_3), payment("pb", "Eb", 50_000, MAR_3)],
    });

  it("two payments on one day: the event whose name is first in the alphabet is first", () => {
    expect(revenueOf(two("Beta Cup", "Alpha Fair"), "B10").lines.map((l) => l.eventName)).toEqual([
      "Alpha Fair",
      "Beta Cup",
    ]);
    expect(revenueOf(two("Alpha Fair", "Beta Cup"), "B10").lines.map((l) => l.eventName)).toEqual([
      "Alpha Fair",
      "Beta Cup",
    ]);
  });

  it("the same name on the same day: the payment decides, by its id", () => {
    const { lines } = revenueOf(two("Same", "Same"), "B10");
    expect(lines.map((l) => l.key)).toEqual(["pa", "pb"]);
  });

  it("an earlier day is after a later day, whatever the names", () => {
    const src = sources({
      events: [event("Ea", { event_name: "Alpha" }), event("Eb", { event_name: "Beta" })],
      lines: [line("Ea", T10, 1, 100_000), line("Eb", T10, 1, 100_000)],
      assigned: [assigned("Ea", "B10", T10), assigned("Eb", "B10", T10)],
      payments: [payment("pa", "Ea", 50_000, MAR_3), payment("pb", "Eb", 50_000, APR_9)],
    });
    expect(revenueOf(src, "B10").lines.map((l) => l.eventName)).toEqual(["Beta", "Alpha"]);
  });
});

describe("revenueBreakdown: names, bleachers and keys", () => {
  it("an event with no name, or a blank one, is Untitled event", () => {
    expect(
      revenueOf(
        sources({ ...b1Sources(), events: [event("E1", { event_name: null, tax_percent: 8 })] }),
        "B15",
      ).lines[0].eventName,
    ).toBe("Untitled event");
    expect(
      revenueOf(
        sources({ ...b1Sources(), events: [event("E1", { event_name: "  ", tax_percent: 8 })] }),
        "B15",
      ).lines[0].eventName,
    ).toBe("Untitled event");
  });

  it("lists the payments of the bleacher it is asked for and no other", () => {
    const src = sources({
      events: [event("E")],
      lines: [line("E", T10, 1, 100_000), line("E", T7, 1, 100_000)],
      assigned: [assigned("E", "B10", T10), assigned("E", "B7", T7)],
      payments: [payment("p1", "E", 100_000, MAR_3)],
    });
    expect(revenueOf(src, "B10").lines).toHaveLength(1);
    expect(revenueOf(src, "B7").lines).toHaveLength(1);
    expect(revenueOf(src, "B-other").lines).toEqual([]);
  });

  it("the same payment is in the modal of each bleacher of its event, with the whole payment and its own part", () => {
    const src = sources({
      events: [event("E")],
      lines: [line("E", T10, 1, 100_000), line("E", T7, 1, 300_000)],
      assigned: [assigned("E", "B10", T10), assigned("E", "B7", T7)],
      payments: [payment("p1", "E", 200_000, MAR_3)],
    });
    const ten = revenueOf(src, "B10").lines[0];
    const seven = revenueOf(src, "B7").lines[0];
    expect([ten.paymentCents, seven.paymentCents]).toEqual([200_000, 200_000]);
    expect(ten.earnedCents).toBeCloseTo(50_000, 6);
    expect(seven.earnedCents).toBeCloseTo(150_000, 6);
  });

  it("keys are unique within a bleacher", () => {
    const { lines } = revenueOf(b1Sources([payment("p4", "E1", -500_000, JUN_1)]), "B15");
    expect(new Set(lines.map((l) => l.key)).size).toBe(lines.length);
  });

  it("the total of an empty list is 0 and hasFallback is false", () => {
    expect(revenueOf(sources({}), "B1")).toEqual({
      lines: [],
      totalUsdCents: 0,
      hasFallback: false,
    });
  });

  it("does not change the rows it is given", () => {
    const rows = bleacherEarningRows(b1Sources(), cadOffice);
    const before = JSON.stringify(rows);
    revenueBreakdown({ bleacherId: "B15", rows, range: ALL_TIME, rates: noRates });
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
  } = {},
) {
  const { costs, labels } = costInputs(c);
  return costBreakdown({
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
    expect(lines[0].usdCents).toBe(0);
    expect(lines[1].usdCents).toBeCloseTo(56_000, 6);
    expect(lines[2].usdCents).toBe(20_000);
    expect(lines[3].usdCents).toBe(30_000);
    expect(lines[4].usdCents).toBeCloseTo(986.3, 2);
  });

  it("the total is $1,069.86", () => {
    expect(result().totalUsdCents).toBeCloseTo(106_986.3, 2);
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
      rate: null,
      usedFallback: false,
    });
    expect(gps.amountCents).toBe(gps.usdCents);
    expect(gps.usdCents).toBe(gpsCents(gpsBleacher, NOV, TODAY));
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
    const { lines, totalUsdCents } = costsOf({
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
      usdCents: 15_000,
    });
    expect(totalUsdCents).toBe(15_000);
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
      costsOf(input, { bleacher: bleacher({ id: "B1" }) }).lines.map((l) => l.usdCents),
    ).toEqual([10_000]);
    expect(
      costsOf(input, { bleacher: bleacher({ id: "B2" }) }).lines.map((l) => l.usdCents),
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
    expect(lines[0]).toMatchObject({ currency: "CAD", amountCents: 15_000, rate: 0.74 });
    expect(lines[0].usdCents).toBeCloseTo(11_100, 6);
  });
});

describe("costBreakdown: B7, CAD pay (R17)", () => {
  it("a tracker paid C$137.00 with no rate: C$137.00, 0.7299 with the fixed rate, $100.00", () => {
    const { lines, hasFallback, totalUsdCents } = costsOf({
      trackers: [tracker({ pay_cents: 13_700 })],
      drivers: [driver({ pay_currency: "CAD" })],
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      currency: "CAD",
      amountCents: 13_700,
      usedFallback: true,
      usdCents: 10_000,
    });
    expect(lines[0].rate).toBeCloseTo(0.729927, 6);
    expect(hasFallback).toBe(true);
    expect(totalUsdCents).toBe(10_000);
  });

  it("with the rate of the day: the rate is not marked and there is no note", () => {
    const { lines, hasFallback } = costsOf(
      {
        trackers: [tracker({ pay_cents: 13_700, date: "2026-11-10" })],
        drivers: [driver({ pay_currency: "CAD" })],
      },
      { rates: rateOn("2026-11-10", 0.74) },
    );
    expect(lines[0]).toMatchObject({ rate: 0.74, usedFallback: false });
    expect(lines[0].usdCents).toBeCloseTo(10_138, 6);
    expect(hasFallback).toBe(false);
  });

  it("a CAD tracker that cost $0 is a row too, and is marked when the fixed rate was used", () => {
    const { lines, hasFallback } = costsOf({
      trackers: [tracker({ pay_cents: null, distance_meters: null })],
      drivers: [driver({ pay_currency: "CAD" })],
    });
    expect(lines[0]).toMatchObject({ amountCents: 0, usdCents: 0, usedFallback: true });
    expect(hasFallback).toBe(true);
  });

  it("a USD row has no rate", () => {
    const { lines } = costsOf({ trackers: [tracker()] });
    expect(lines[0]).toMatchObject({ currency: "USD", rate: null, usedFallback: false });
  });
});

describe("costBreakdown: B8 and D45, nothing and GPS only", () => {
  it("a bleacher with no tracker, no repair and no GPS device has no row", () => {
    expect(costsOf({})).toEqual({ lines: [], totalUsdCents: 0, hasFallback: false });
  });

  it("a bleacher with a device and nothing else has the GPS row only", () => {
    const { lines } = costsOf({}, { bleacher: gpsBleacher, range: NOV });
    expect(lines.map((l) => l.kind)).toEqual(["gps"]);
  });

  it("a range that ends before the bleacher was created has no GPS row", () => {
    const { lines, totalUsdCents } = costsOf(
      {},
      { bleacher: gpsBleacher, range: { from: null, to: "2026-10-29" } },
    );
    expect(lines).toEqual([]);
    expect(totalUsdCents).toBe(0);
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

  const cadEvent = sources({
    events: [event("E", { sales_office_uuid: "office-ca", tax_percent: 13 })],
    lines: [line("E", T10, 3, 123_457), line("E", null, 1, -3_333)],
    assigned: [assigned("E", "B1", T10)],
    payments: [
      payment("c1", "E", 111_111, "2031-03-03T17:00:00.000Z", { currency: "CAD" }),
      payment("c2", "E", 77_777, "2031-04-09T17:00:00.000Z", { currency: "CAD" }),
      payment("c3", "E", 33_333, "2031-05-02T17:00:00.000Z", { currency: "CAD" }),
      payment("c4", "E", -9_999, "2031-06-01T17:00:00.000Z", { currency: "CAD" }),
    ],
  });
  const noLines = sources({
    events: [event("E", { contract_revenue_cents: 3_070_000, tax_amount_cents: 247_000 })],
    assigned: [assigned("E", "B1", T10), assigned("E", "B2", T7), assigned("E", "B3", null)],
    attachedCounts: [{ event_uuid: "E", attached_count: 4 }],
    payments: [
      payment("n1", "E", 1_000_000, "2031-03-03T17:00:00.000Z"),
      payment("n2", "E", 2_070_000, "2031-04-09T17:00:00.000Z"),
    ],
  });

  const cases: Case[] = [
    {
      name: "B1 All time",
      revenue: { sources: b1Sources() },
      bleacher: bleacher({ id: "B15" }),
      range: ALL_TIME,
      rates: noRates,
    },
    {
      name: "B1 Apr 1 to Jun 30",
      revenue: { sources: b1Sources() },
      bleacher: bleacher({ id: "B15" }),
      range: { from: "2031-04-01", to: "2031-06-30" },
      rates: noRates,
    },
    {
      name: "B2 with the refund",
      revenue: { sources: b1Sources([payment("p4", "E1", -500_000, JUN_1)]) },
      bleacher: bleacher({ id: "B15" }),
      range: ALL_TIME,
      rates: noRates,
    },
    {
      name: "B3 CAD with a rate",
      revenue: { sources: cadEvent, currencyOf: cadOffice },
      bleacher: bleacher({ id: "B1" }),
      range: ALL_TIME,
      rates: flatRate(0.7312345),
    },
    {
      name: "B3 CAD with the fixed rate",
      revenue: { sources: cadEvent, currencyOf: cadOffice },
      bleacher: bleacher({ id: "B1" }),
      range: ALL_TIME,
      rates: noRates,
    },
    {
      name: "B3 CAD with a rate on some days only",
      revenue: { sources: cadEvent, currencyOf: cadOffice },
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
      name: "B4 nothing earned",
      revenue: {
        sources: sources({
          events: [event("E6")],
          lines: [line("E6", T10, 2, 310_000), line("E6", T7, 1, 220_000)],
          assigned: [assigned("E6", "B15", T15)],
          payments: [payment("p1", "E6", 420_000, MAR_3), payment("p2", "E6", 420_000, APR_9)],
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
      name: "a CAD payment of C$1.03 with the fixed rate is divided by 1.37 too",
      revenue: {
        sources: sources({
          events: [event("E", { sales_office_uuid: "office-ca" })],
          lines: [line("E", T10, 1, 103)],
          assigned: [assigned("E", "B10", T10)],
          payments: [payment("p1", "E", 103, MAR_3, { currency: "CAD" })],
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

  it.each(cases)("$name", ({ revenue, cost, bleacher: b, range, rates }) => {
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
    });
    const row = numbers.rows[0];

    const revenueList = revenueBreakdown({ bleacherId: b.id, rows, range, rates });
    const costList = costBreakdown({ bleacher: b, costs, labels, range, today: TODAY, rates });

    // Exactly equal, not close: the same sums in the same order.
    expect(revenueList.totalUsdCents).toBe(row.revenueCents);
    expect(costList.totalUsdCents).toBe(row.costsCents);
    // The rows shown add up to it, within float dust.
    expect(revenueList.lines.reduce((sum, l) => sum + l.usdCents, 0)).toBeCloseTo(
      row.revenueCents,
      6,
    );
    expect(costList.lines.reduce((sum, l) => sum + l.usdCents, 0)).toBeCloseTo(row.costsCents, 6);
  });

  it("the number a cell shows is the total of the list rounded to dollars", () => {
    const rows = bleacherEarningRows(b1Sources(), cadOffice);
    const numbers = roiNumbers({
      bleachers: [bleacher({ id: "B15" })],
      earnings: toEarnings(rows),
      costs: [],
      range: ALL_TIME,
      today: TODAY,
      rates: noRates,
    });
    const list = revenueBreakdown({ bleacherId: "B15", rows, range: ALL_TIME, rates: noRates });
    expect(Math.round(list.totalUsdCents / 100)).toBe(
      Math.round(numbers.rows[0].revenueCents / 100),
    );
    expect(Math.round(list.totalUsdCents / 100)).toBe(3_895);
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
    });
    expect(Math.round(list.totalUsdCents)).toBe(106_986);
    expect(Math.round(list.totalUsdCents / 100)).toBe(1_070);
  });
});
