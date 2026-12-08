import { describe, expect, it } from "vitest";
import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import {
  bleacherEarningRows,
  bleacherEarnings,
  toEarnings,
  type RevenueSources,
  type RoiAssignedBleacherRow,
  type RoiAttachedCountRow,
  type RoiEarning,
  type RoiEarningRow,
  type RoiEventRow,
} from "./bleacherEarnings";
import type { RoiLineRow } from "./eventPrices";

// docs/specs/accountant-roi-08-revenue-by-event-start.md §1 (R22 to R26) and §3 (E27 to E39), which
// replace the payment tests of specs 02 and 06: no payment is read, every event of R1 is paid in
// full, and each live bleacher earns its whole amount on the start date of the event. Cents.

const T15 = "type-15-row";
const T10 = "type-10-row";
const T7 = "type-7-row";

const START = "2026-11-10";

const usd = (): Currency => "USD";

function event(id: string, overrides: Partial<RoiEventRow> = {}): RoiEventRow {
  return {
    id,
    event_name: null,
    event_start: START,
    address_state_province: null,
    sales_office_uuid: null,
    tax_percent: null,
    tax_amount_cents: null,
    contract_revenue_cents: null,
    ...overrides,
  };
}

function line(
  eventUuid: string,
  bleacherTypeUuid: string | null,
  quantity: number | null,
  valueCents: number | null,
): RoiLineRow {
  return {
    event_uuid: eventUuid,
    bleacher_type_uuid: bleacherTypeUuid,
    quantity,
    value_cents: valueCents,
  };
}

function assigned(
  eventUuid: string,
  bleacherUuid: string,
  typeUuid: string | null,
): RoiAssignedBleacherRow {
  return { event_uuid: eventUuid, bleacher_uuid: bleacherUuid, bleacher_type_uuid: typeUuid };
}

function attachedCount(eventUuid: string | null, count: number): RoiAttachedCountRow {
  return { event_uuid: eventUuid, attached_count: count };
}

const sources = (parts: Partial<RevenueSources>): RevenueSources => ({
  events: [],
  lines: [],
  assigned: [],
  attachedCounts: [],
  ...parts,
});

/** The event of the request: 4,100 x 2, 3,100 x 5, 2,200 x 4, a 5% discount, 8% tax. */
const E1_LINES = (eventUuid: string): RoiLineRow[] => [
  line(eventUuid, T15, 2, 410_000),
  line(eventUuid, T10, 5, 310_000),
  line(eventUuid, T7, 4, 220_000),
  line(eventUuid, null, 1, -162_500),
];
const E1_EVENT = (id: string, overrides: Partial<RoiEventRow> = {}) =>
  event(id, { tax_percent: 8, ...overrides });

const byBleacher = (earnings: readonly RoiEarning[]) =>
  Object.fromEntries(earnings.map((e) => [e.bleacherId, e.cents]));

describe("bleacherEarnings: an event with lines earns its full price on its start date (D46)", () => {
  it("E27: the three bleachers of the request's event earn 3,895, 2,945 and 2,090, on the day it starts, with no payment", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [E1_EVENT("E1", { event_start: "2026-11-10" })],
        lines: E1_LINES("E1"),
        assigned: [
          assigned("E1", "B15", T15),
          assigned("E1", "B10", T10),
          assigned("E1", "B7", T7),
        ],
      }),
      usd,
    );
    expect(earnings).toEqual([
      { bleacherId: "B15", day: "2026-11-10", currency: "USD", cents: 389_500 },
      { bleacherId: "B10", day: "2026-11-10", currency: "USD", cents: 294_500 },
      { bleacherId: "B7", day: "2026-11-10", currency: "USD", cents: 209_000 },
    ]);
    expect(earnings.reduce((sum, e) => sum + e.cents, 0)).toBeCloseTo(893_000, 6);
  });

  it("E28: payments do not matter: the earnings are exactly those of E27 even when a payment is given", () => {
    const base = sources({
      events: [E1_EVENT("E1")],
      lines: E1_LINES("E1"),
      assigned: [assigned("E1", "B15", T15), assigned("E1", "B10", T10), assigned("E1", "B7", T7)],
    });
    const withPayments = {
      ...base,
      payments: [
        { id: "p1", event_uuid: "E1", amount_cents: 1_667_250, status: "succeeded" },
        { id: "p2", event_uuid: "E1", amount_cents: 99, status: "succeeded", deleted_at: "x" },
        { id: "p3", event_uuid: "E1", amount_cents: -500_000, status: "succeeded" },
      ],
    } as unknown as RevenueSources;
    expect(bleacherEarnings(withPayments, usd)).toEqual(bleacherEarnings(base, usd));
  });

  it("E29: a discount by amount takes its percent off every price", () => {
    // The same lines with a discount line of -90,000: d = 0.02769231.
    const earnings = bleacherEarnings(
      sources({
        events: [E1_EVENT("E1")],
        lines: [
          line("E1", T15, 2, 410_000),
          line("E1", T10, 5, 310_000),
          line("E1", T7, 4, 220_000),
          line("E1", null, 1, -90_000),
        ],
        assigned: [
          assigned("E1", "B15", T15),
          assigned("E1", "B10", T10),
          assigned("E1", "B7", T7),
        ],
      }),
      usd,
    );
    const cents = byBleacher(earnings);
    expect(cents.B15).toBeCloseTo(398_646.15, 2);
    expect(cents.B10).toBeCloseTo(301_415.38, 2);
    expect(cents.B7).toBeCloseTo(213_907.69, 2);
    expect(earnings.reduce((sum, e) => sum + e.cents, 0)).toBeCloseTo(913_969.23, 2);
  });

  it("the tax is never revenue: the price is the line price, whatever the tax of the event", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E", { tax_percent: 13 })],
        lines: [line("E", T10, 1, 100_000)],
        assigned: [assigned("E", "B10", T10)],
      }),
      usd,
    );
    expect(earnings).toEqual([{ bleacherId: "B10", day: START, currency: "USD", cents: 100_000 }]);
  });

  it("D3: two lines of one type with different prices give the average", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E")],
        lines: [line("E", T10, 2, 310_000), line("E", T10, 1, 280_000)],
        assigned: [assigned("E", "B10", T10)],
      }),
      usd,
    );
    expect(earnings[0].cents).toBeCloseTo(300_000, 6);
  });

  it("D4: a second bleacher of a type whose line is for one earns the price as well", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E")],
        lines: [line("E", T10, 1, 310_000)],
        assigned: [assigned("E", "B10a", T10), assigned("E", "B10b", T10)],
      }),
      usd,
    );
    expect(earnings.map((e) => [e.bleacherId, e.cents])).toEqual([
      ["B10a", 310_000],
      ["B10b", 310_000],
    ]);
  });

  it("E33 (D4): a bleacher of a type with no line, or with no type, earns nothing", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E")],
        lines: [line("E", T10, 2, 310_000), line("E", T7, 1, 220_000)],
        assigned: [
          assigned("E", "B10", T10),
          assigned("E", "B7", T7),
          assigned("E", "B15", T15),
          assigned("E", "B-untyped", null),
        ],
      }),
      usd,
    );
    expect(byBleacher(earnings)).toEqual({ B10: 310_000, B7: 220_000 });
  });

  it("E33: an event with no bleacher line, only services, earns nothing", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E")],
        lines: [line("E", null, 1, 100_000)],
        assigned: [assigned("E", "B10", T10)],
        attachedCounts: [attachedCount("E", 1)],
        // The contract amount must not be used when the event has a line of any kind.
      }),
      usd,
    );
    expect(earnings).toEqual([]);
  });

  it("E33: an event with lines and no bleacher attached earns nothing", () => {
    expect(
      bleacherEarnings(
        sources({ events: [event("E")], lines: [line("E", T10, 1, 310_000)], assigned: [] }),
        usd,
      ),
    ).toEqual([]);
  });

  it("E33: lines that add up to 0 earn nothing", () => {
    expect(
      bleacherEarnings(
        sources({
          events: [event("E")],
          lines: [line("E", T10, 1, 310_000), line("E", null, 1, -310_000)],
          assigned: [assigned("E", "B10", T10)],
        }),
        usd,
      ),
    ).toEqual([]);
  });

  it("a deleted bleacher is not in the assigned rows, so it earns nothing, and the live one is not changed", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E")],
        lines: [line("E", T10, 2, 310_000)],
        assigned: [assigned("E", "B10-live", T10)],
      }),
      usd,
    );
    expect(earnings.map((e) => [e.bleacherId, e.cents])).toEqual([["B10-live", 310_000]]);
  });

  it("E39: a bleacher listed twice in one event earns once", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E")],
        lines: [line("E", T10, 1, 310_000)],
        assigned: [assigned("E", "B10", T10), assigned("E", "B10", T10)],
      }),
      usd,
    );
    expect(earnings).toEqual([{ bleacherId: "B10", day: START, currency: "USD", cents: 310_000 }]);
  });

  it("E39: a bleacher on two events earns from each, on the start date of each", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [
          event("E-a", { event_start: "2026-03-10" }),
          event("E-b", { event_start: "2026-04-20" }),
        ],
        lines: [line("E-a", T10, 1, 310_000), line("E-b", T10, 1, 280_000)],
        assigned: [assigned("E-a", "B10", T10), assigned("E-b", "B10", T10)],
      }),
      usd,
    );
    expect(earnings).toEqual([
      { bleacherId: "B10", day: "2026-03-10", currency: "USD", cents: 310_000 },
      { bleacherId: "B10", day: "2026-04-20", currency: "USD", cents: 280_000 },
    ]);
  });

  it("the lines and the bleachers of another event are not the event's", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E-a"), event("E-b")],
        lines: [line("E-a", T10, 1, 310_000), line("E-b", T7, 1, 220_000)],
        assigned: [assigned("E-a", "B10", T10), assigned("E-b", "B7", T7)],
      }),
      usd,
    );
    expect(byBleacher(earnings)).toEqual({ B10: 310_000, B7: 220_000 });
  });

  it("an event not in `events` (lost, deleted, not booked) earns nothing", () => {
    // R1 is applied by the query: the rows of the event are still around, the event is not.
    const earnings = bleacherEarnings(
      sources({
        events: [],
        lines: [line("GONE", T10, 1, 310_000)],
        assigned: [assigned("GONE", "B10", T10)],
      }),
      usd,
    );
    expect(earnings).toEqual([]);
  });
});

describe("bleacherEarnings: the day is the start date of the event (R22)", () => {
  const earnedOn = (start: string | null) =>
    bleacherEarnings(
      sources({
        events: [event("E", { event_start: start })],
        lines: [line("E", T10, 1, 310_000)],
        assigned: [assigned("E", "B10", T10)],
      }),
      usd,
    ).map((e) => e.day);

  it("is the date as it is stored", () => {
    expect(earnedOn("2026-11-10")).toEqual(["2026-11-10"]);
  });

  it("E34 (D47): an event that has not started earns on its start date, however far in the future", () => {
    expect(earnedOn("2027-03-01")).toEqual(["2027-03-01"]);
    expect(earnedOn("2099-12-31")).toEqual(["2099-12-31"]);
  });

  it("a date with a time after it is the date: no time zone moves it", () => {
    expect(earnedOn("2026-11-10T00:00:00.000Z")).toEqual(["2026-11-10"]);
    expect(earnedOn("2026-11-10 00:00:00")).toEqual(["2026-11-10"]);
  });

  it.each([null, "", "   ", "not a date", "2026-13-40", "10/11/2026"])(
    "E38: %j is no readable start date, so the event earns nothing",
    (start) => {
      expect(earnedOn(start)).toEqual([]);
    },
  );

  it("an event with no start date has no row either, not even a row of 0", () => {
    const rows = bleacherEarningRows(
      sources({
        events: [event("E", { event_start: null })],
        lines: [line("E", T10, 1, 310_000)],
        assigned: [assigned("E", "B10", T10)],
      }),
      usd,
    );
    expect(rows).toEqual([]);
  });

  it("only the event without a date is dropped: its neighbour still earns", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E-none", { event_start: null }), event("E-ok")],
        lines: [line("E-none", T10, 1, 310_000), line("E-ok", T10, 1, 100_000)],
        assigned: [assigned("E-none", "B10", T10), assigned("E-ok", "B10", T10)],
      }),
      usd,
    );
    expect(earnings).toEqual([{ bleacherId: "B10", day: START, currency: "USD", cents: 100_000 }]);
  });
});

describe("bleacherEarnings: the currency of each earning (R25)", () => {
  it("is what `currencyOf` says of the event, for each event on its own", () => {
    const currencyOf = (e: RoiEventRow): Currency =>
      e.sales_office_uuid === "office-ca" ? "CAD" : "USD";
    const earnings = bleacherEarnings(
      sources({
        events: [
          event("E-ca", { sales_office_uuid: "office-ca" }),
          event("E-us", { sales_office_uuid: "office-us" }),
        ],
        lines: [line("E-ca", T10, 1, 100_000), line("E-us", T7, 1, 220_000)],
        assigned: [assigned("E-ca", "B-ca", T10), assigned("E-us", "B-us", T7)],
      }),
      currencyOf,
    );
    expect(earnings).toEqual([
      { bleacherId: "B-ca", day: START, currency: "CAD", cents: 100_000 },
      { bleacherId: "B-us", day: START, currency: "USD", cents: 220_000 },
    ]);
  });

  it("is asked of the whole event row, so the province of its address can decide", () => {
    const seen: (string | null)[] = [];
    bleacherEarnings(
      sources({
        events: [event("E", { address_state_province: "Ontario" })],
        lines: [line("E", T10, 1, 100_000)],
        assigned: [assigned("E", "B10", T10)],
      }),
      (e) => {
        seen.push(e.address_state_province);
        return "CAD";
      },
    );
    expect(seen.length).toBeGreaterThan(0);
    expect(new Set(seen)).toEqual(new Set(["Ontario"]));
  });
});

// Spec 06 (D27 to D29, unchanged) with spec 08's day: an event with no non-deleted line at all
// shares its contract amount without tax equally over every bleacher attached to it, deleted ones
// included, and each live bleacher earns its part in full on the start date.
describe("bleacherEarnings: an event with no line items", () => {
  const forBleacher = (earnings: RoiEarning[], bleacherId: string) =>
    earnings.filter((e) => e.bleacherId === bleacherId);

  it("three bleachers share the whole amount equally, whatever their type, in full on the start date", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E19", { contract_revenue_cents: 3_070_000, event_start: "2026-12-20" })],
        assigned: [
          assigned("E19", "B1", T10),
          assigned("E19", "B2", T7),
          assigned("E19", "B3", null),
        ],
        attachedCounts: [attachedCount("E19", 3)],
      }),
      usd,
    );
    expect(earnings).toHaveLength(3);
    for (const e of earnings) {
      expect(e.day).toBe("2026-12-20");
      expect(e.currency).toBe("USD");
      expect(e.cents).toBeCloseTo(1_023_333.33, 2);
    }
    expect(earnings.reduce((sum, e) => sum + e.cents, 0)).toBeCloseTo(3_070_000, 4);
  });

  it("E30 (tax): the part is the amount without the tax", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E30", { contract_revenue_cents: 3_334_500, tax_amount_cents: 247_000 })],
        assigned: [
          assigned("E30", "B1", T10),
          assigned("E30", "B2", T10),
          assigned("E30", "B3", T10),
        ],
        attachedCounts: [attachedCount("E30", 3)],
      }),
      usd,
    );
    // A = 3,087,500; each of three parts is 1,029,166.67.
    expect(earnings).toHaveLength(3);
    for (const e of earnings) expect(e.cents).toBeCloseTo(1_029_166.67, 2);
  });

  it("E31 (tax by percent): with no tax amount the tax is backed out of the total with the percent", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E31", { contract_revenue_cents: 1_130_000, tax_percent: 13 })],
        assigned: [assigned("E31", "B1", T10), assigned("E31", "B2", T10)],
        attachedCounts: [attachedCount("E31", 2)],
      }),
      usd,
    );
    expect(earnings.map((e) => [e.bleacherId, e.cents])).toEqual([
      ["B1", 500_000],
      ["B2", 500_000],
    ]);
  });

  it("E32 (D29): a deleted attached bleacher keeps its part, and the part goes to nobody", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E32", { contract_revenue_cents: 3_000_000 })],
        // The assigned query leaves the deleted bleacher out; the count includes it.
        assigned: [assigned("E32", "B1", T10), assigned("E32", "B2", T10)],
        attachedCounts: [attachedCount("E32", 3)],
      }),
      usd,
    );
    // Divided by the live ones only it would be 1,500,000 each.
    expect(earnings.map((e) => [e.bleacherId, e.cents])).toEqual([
      ["B1", 1_000_000],
      ["B2", 1_000_000],
    ]);
  });

  it("an event with one service line is not an event with no line items: it earns nothing, as before", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E", { contract_revenue_cents: 3_000_000 })],
        lines: [line("E", null, 1, 100_000)],
        assigned: [assigned("E", "B1", T10)],
        attachedCounts: [attachedCount("E", 1)],
      }),
      usd,
    );
    expect(earnings).toEqual([]);
  });

  it("with a bleacher line the event follows its lines and its contract amount is not used", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E", { contract_revenue_cents: 3_000_000 })],
        lines: [line("E", T10, 1, 100_000)],
        assigned: [assigned("E", "B10", T10), assigned("E", "B7", T7)],
        attachedCounts: [attachedCount("E", 2)],
      }),
      usd,
    );
    expect(earnings).toEqual([{ bleacherId: "B10", day: START, currency: "USD", cents: 100_000 }]);
  });

  describe("E33: nothing to share", () => {
    const base = (over: Partial<RoiEventRow>, parts: Partial<RevenueSources> = {}) =>
      bleacherEarnings(
        sources({
          events: [event("E", over)],
          assigned: [assigned("E", "B1", T10), assigned("E", "B2", T10)],
          attachedCounts: [attachedCount("E", 2)],
          ...parts,
        }),
        usd,
      );

    it.each([
      ["empty", null],
      ["0", 0],
      ["1 or less (negative)", -500_000],
    ])("a contract amount that is %s earns nothing", (_label, amount) => {
      expect(base({ contract_revenue_cents: amount })).toEqual([]);
    });

    it("no bleacher attached earns nothing", () => {
      expect(
        base({ contract_revenue_cents: 1_000_000 }, { assigned: [], attachedCounts: [] }),
      ).toEqual([]);
    });

    it("only deleted bleachers attached earns nothing: the count says 2, no live bleacher is listed", () => {
      expect(base({ contract_revenue_cents: 1_000_000 }, { assigned: [] })).toEqual([]);
    });

    it("a tax larger than the contract amount leaves nothing to share", () => {
      expect(base({ contract_revenue_cents: 1_000_000, tax_amount_cents: 1_200_000 })).toEqual([]);
    });

    it("a tax equal to the contract amount leaves nothing to share", () => {
      expect(base({ contract_revenue_cents: 1_000_000, tax_amount_cents: 1_000_000 })).toEqual([]);
    });
  });

  it("a bleacher listed twice in one event is one earner, and the count of attached bleachers is the divisor", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E", { contract_revenue_cents: 1_000_000 })],
        assigned: [assigned("E", "B1", T10), assigned("E", "B1", T10)],
        attachedCounts: [attachedCount("E", 1)],
      }),
      usd,
    );
    expect(earnings).toEqual([{ bleacherId: "B1", day: START, currency: "USD", cents: 1_000_000 }]);
  });

  it("two such events share a bleacher: it earns from each, on the days of each", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [
          event("E-a", { contract_revenue_cents: 1_000_000, event_start: "2026-03-10" }),
          event("E-b", { contract_revenue_cents: 600_000, event_start: "2026-04-10" }),
        ],
        assigned: [
          assigned("E-a", "B1", T10),
          assigned("E-a", "B2", T10),
          assigned("E-b", "B1", T10),
        ],
        attachedCounts: [attachedCount("E-a", 2), attachedCount("E-b", 1)],
      }),
      usd,
    );
    expect(forBleacher(earnings, "B1").map((e) => [e.day, e.cents])).toEqual([
      ["2026-03-10", 500_000],
      ["2026-04-10", 600_000],
    ]);
    expect(forBleacher(earnings, "B2").map((e) => [e.day, e.cents])).toEqual([
      ["2026-03-10", 500_000],
    ]);
  });

  it("the divisor is never below the number of live earners: a count that lags behind is not trusted", () => {
    // The two queries are separate, so the count may say 1 while two live bleachers are listed.
    const lagging = bleacherEarnings(
      sources({
        events: [event("E", { contract_revenue_cents: 1_000_000 })],
        assigned: [assigned("E", "B1", T10), assigned("E", "B2", T10)],
        attachedCounts: [attachedCount("E", 1)],
      }),
      usd,
    );
    expect(lagging.map((e) => [e.bleacherId, e.cents])).toEqual([
      ["B1", 500_000],
      ["B2", 500_000],
    ]);
    // With no count row at all the live bleachers are the divisor.
    const missing = bleacherEarnings(
      sources({
        events: [event("E", { contract_revenue_cents: 1_000_000 })],
        assigned: [assigned("E", "B1", T10), assigned("E", "B2", T10)],
      }),
      usd,
    );
    expect(missing.map((e) => [e.bleacherId, e.cents])).toEqual([
      ["B1", 500_000],
      ["B2", 500_000],
    ]);
  });

  it("a count row of another event, or with no event, is not the event's count", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E", { contract_revenue_cents: 1_000_000 })],
        assigned: [assigned("E", "B1", T10)],
        attachedCounts: [attachedCount("OTHER", 9), attachedCount(null, 9), attachedCount("E", 2)],
      }),
      usd,
    );
    expect(earnings.map((e) => [e.bleacherId, e.cents])).toEqual([["B1", 500_000]]);
  });

  it("an event with no line items and no start date earns nothing", () => {
    expect(
      bleacherEarnings(
        sources({
          events: [event("E", { contract_revenue_cents: 1_000_000, event_start: null })],
          assigned: [assigned("E", "B1", T10)],
          attachedCounts: [attachedCount("E", 1)],
        }),
        usd,
      ),
    ).toEqual([]);
  });
});

// The rows behind the modal (spec 07 R15, changed by spec 08 R24): one row for each event and live
// bleacher, the rows of 0 kept (D35).
describe("bleacherEarningRows (R24)", () => {
  const rowsOf = (parts: Partial<RevenueSources>, currencyOf: (e: RoiEventRow) => Currency = usd) =>
    bleacherEarningRows(sources(parts), currencyOf);

  it("one row for each event and live bleacher, with the event's id and name and the start date", () => {
    const rows = rowsOf({
      events: [E1_EVENT("E1", { event_name: "Spring Fair", event_start: "2031-03-03" })],
      lines: E1_LINES("E1"),
      assigned: [assigned("E1", "B15", T15), assigned("E1", "B10", T10)],
    });
    expect(rows).toEqual([
      {
        bleacherId: "B15",
        eventId: "E1",
        eventName: "Spring Fair",
        day: "2031-03-03",
        currency: "USD",
        cents: 389_500,
      },
      {
        bleacherId: "B10",
        eventId: "E1",
        eventName: "Spring Fair",
        day: "2031-03-03",
        currency: "USD",
        cents: 294_500,
      },
    ]);
  });

  it("has no payment field: a row is an event, not a payment", () => {
    const [row] = rowsOf({
      events: [event("E")],
      lines: [line("E", T10, 1, 310_000)],
      assigned: [assigned("E", "B10", T10)],
    });
    expect(Object.keys(row).sort()).toEqual(
      ["bleacherId", "cents", "currency", "day", "eventId", "eventName"].sort(),
    );
  });

  it("carries null for an event with no name", () => {
    const rows = rowsOf({
      events: [event("E")],
      lines: [line("E", T10, 1, 310_000)],
      assigned: [assigned("E", "B10", T10)],
    });
    expect(rows.every((r) => r.eventName === null)).toBe(true);
  });

  describe("an event the bleacher is attached to that earns nothing is a row of 0 (D35)", () => {
    it("a bleacher with no type", () => {
      const rows = rowsOf({
        events: [event("E")],
        lines: [line("E", T10, 1, 310_000)],
        assigned: [assigned("E", "B-untyped", null)],
      });
      expect(rows.map((r) => [r.bleacherId, r.eventId, r.cents])).toEqual([["B-untyped", "E", 0]]);
    });

    it("a bleacher of a type with no line in the event", () => {
      const rows = rowsOf({
        events: [event("E6")],
        lines: [line("E6", T10, 2, 310_000), line("E6", T7, 1, 220_000)],
        assigned: [
          assigned("E6", "B10", T10),
          assigned("E6", "B7", T7),
          assigned("E6", "B15", T15),
        ],
      });
      expect(rows.map((r) => [r.bleacherId, r.cents])).toEqual([
        ["B10", 310_000],
        ["B7", 220_000],
        ["B15", 0],
      ]);
    });

    it("an event whose lines add up to 0", () => {
      const rows = rowsOf({
        events: [event("E")],
        lines: [line("E", T10, 1, 310_000), line("E", null, 1, -310_000)],
        assigned: [assigned("E", "B10", T10)],
      });
      expect(rows.map((r) => [r.bleacherId, r.cents])).toEqual([["B10", 0]]);
    });

    it("an event with only service lines", () => {
      const rows = rowsOf({
        events: [event("E")],
        lines: [line("E", null, 1, 100_000)],
        assigned: [assigned("E", "B10", T10)],
      });
      expect(rows.map((r) => [r.bleacherId, r.cents])).toEqual([["B10", 0]]);
    });

    it("an event with no line items and no contract amount", () => {
      const rows = rowsOf({
        events: [event("E", { contract_revenue_cents: null })],
        assigned: [assigned("E", "B10", T10)],
        attachedCounts: [attachedCount("E", 1)],
      });
      expect(rows.map((r) => [r.bleacherId, r.cents])).toEqual([["B10", 0]]);
    });

    it("an event with no line items and a tax as large as its contract amount", () => {
      const rows = rowsOf({
        events: [event("E", { contract_revenue_cents: 1_000_000, tax_amount_cents: 1_000_000 })],
        assigned: [assigned("E", "B10", T10)],
        attachedCounts: [attachedCount("E", 1)],
      });
      expect(rows.map((r) => [r.bleacherId, r.cents])).toEqual([["B10", 0]]);
    });

    it("is 0, not -0", () => {
      const rows = rowsOf({
        events: [event("E", { contract_revenue_cents: 0 })],
        assigned: [assigned("E", "B10", T10)],
      });
      expect(rows.map((r) => Object.is(r.cents, 0))).toEqual([true]);
    });
  });

  describe("what is not a row", () => {
    it("an event that is not in `events`", () => {
      expect(
        rowsOf({
          events: [],
          lines: [line("E", T10, 1, 310_000)],
          assigned: [assigned("E", "B10", T10)],
        }),
      ).toEqual([]);
    });

    it("a deleted bleacher: it is not in the assigned rows", () => {
      const rows = rowsOf({
        events: [event("E")],
        lines: [line("E", T10, 1, 310_000)],
        assigned: [assigned("E", "B-live", T10)],
      });
      expect(new Set(rows.map((r) => r.bleacherId))).toEqual(new Set(["B-live"]));
    });

    it("an event with no live bleacher", () => {
      expect(rowsOf({ events: [event("E")], lines: [line("E", T10, 1, 310_000)] })).toEqual([]);
    });
  });

  it("a bleacher attached twice to one event has one row", () => {
    const rows = rowsOf({
      events: [event("E")],
      lines: [line("E", T10, 1, 310_000)],
      assigned: [assigned("E", "B10", T10), assigned("E", "B10", T10)],
    });
    expect(rows).toHaveLength(1);
  });

  it("the currency of a row is the event's", () => {
    const currencyOf = (e: RoiEventRow): Currency =>
      e.address_state_province === "Ontario" ? "CAD" : "USD";
    const rows = rowsOf(
      {
        events: [event("E", { address_state_province: "Ontario" })],
        lines: [line("E", T10, 1, 100_000)],
        assigned: [assigned("E", "B10", T10)],
      },
      currencyOf,
    );
    expect(rows[0]).toMatchObject({ currency: "CAD", cents: 100_000 });
  });

  it("does not change the rows it is given", () => {
    const input = sources({
      events: [E1_EVENT("E1")],
      lines: E1_LINES("E1"),
      assigned: [assigned("E1", "B15", T15)],
      attachedCounts: [attachedCount("E1", 1)],
    });
    const before = JSON.stringify(input);
    bleacherEarningRows(input, usd);
    bleacherEarnings(input, usd);
    expect(JSON.stringify(input)).toBe(before);
  });
});

describe("toEarnings", () => {
  const row = (over: Partial<RoiEarningRow>): RoiEarningRow => ({
    bleacherId: "B1",
    eventId: "E",
    eventName: "Event",
    day: "2031-03-03",
    currency: "USD",
    cents: 500,
    ...over,
  });

  it("keeps the rows with cents other than 0, as RoiEarning, in their order", () => {
    const earnings = toEarnings([
      row({ eventId: "a", cents: 500, day: "2031-03-03" }),
      row({ eventId: "b", cents: 0 }),
      row({ eventId: "c", cents: 250, day: "2031-04-04", currency: "CAD", bleacherId: "B2" }),
      row({ eventId: "d", cents: -0 }),
    ]);
    expect(earnings).toEqual([
      { bleacherId: "B1", day: "2031-03-03", currency: "USD", cents: 500 },
      { bleacherId: "B2", day: "2031-04-04", currency: "CAD", cents: 250 },
    ]);
  });

  it("gives an empty list for no rows and for rows that are all 0", () => {
    expect(toEarnings([])).toEqual([]);
    expect(toEarnings([row({ cents: 0 }), row({ cents: 0 })])).toEqual([]);
  });

  it("does not change the rows it is given", () => {
    const rows = Object.freeze([Object.freeze(row({})), Object.freeze(row({ cents: 0 }))]);
    expect(() => toEarnings(rows)).not.toThrow();
  });

  it("bleacherEarnings is toEarnings of the rows", () => {
    const src = sources({
      events: [E1_EVENT("E1")],
      lines: E1_LINES("E1"),
      assigned: [assigned("E1", "B15", T15), assigned("E1", "B-none", null)],
    });
    expect(bleacherEarnings(src, usd)).toEqual(toEarnings(bleacherEarningRows(src, usd)));
    expect(bleacherEarnings(src, usd)).toHaveLength(1);
  });
});
