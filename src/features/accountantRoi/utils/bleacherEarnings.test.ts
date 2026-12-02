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
import type { RoiPaymentRow } from "./paymentShares";

// docs/specs/accountant-roi-02-revenue.md §1 (R1, R4, R7) and §3 (E5 to E7), and
// docs/specs/accountant-roi-06-events-without-lines.md §1 and §3 (E19 to E26). Cents everywhere.

const T15 = "type-15-row";
const T10 = "type-10-row";
const T7 = "type-7-row";

const usd = (): Currency => "USD";

function event(id: string, overrides: Partial<RoiEventRow> = {}): RoiEventRow {
  return {
    id,
    event_name: null,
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

function payment(
  id: string,
  eventUuid: string,
  amountCents: number,
  paidAt: string,
  overrides: Partial<RoiPaymentRow> = {},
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
    ...overrides,
  };
}

/**
 * Every `sources` this file builds, in the order the tests build them: the last test of the file
 * checks R21 on all of them (it relies on the file running in order, so run the whole file).
 */
const BUILT: RevenueSources[] = [];

const sources = (parts: Partial<RevenueSources>): RevenueSources => {
  const built: RevenueSources = {
    events: [],
    lines: [],
    assigned: [],
    payments: [],
    attachedCounts: [],
    ...parts,
  };
  BUILT.push(built);
  return built;
};

/** The event of the request: 4,100 x 2, 3,100 x 5, 2,200 x 4, a 5% discount, 8% tax. */
const E1_LINES = (eventUuid: string): RoiLineRow[] => [
  line(eventUuid, T15, 2, 410_000),
  line(eventUuid, T10, 5, 310_000),
  line(eventUuid, T7, 4, 220_000),
  line(eventUuid, null, 1, -162_500),
];
const E1_EVENT = (id: string, overrides: Partial<RoiEventRow> = {}) =>
  event(id, { tax_percent: 8, ...overrides });

describe("bleacherEarnings", () => {
  it("E5: one 15-row bleacher of the request's event earns on each payment, a refund earns less than 0", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [E1_EVENT("E1")],
        lines: E1_LINES("E1"),
        assigned: [assigned("E1", "B15", T15)],
        payments: [
          payment("p1", "E1", 1_667_250, "2026-03-10T15:00:00.000Z"),
          payment("p2", "E1", 1_667_250, "2026-04-10T15:00:00.000Z"),
          payment("p3", "E1", 100_000, "2026-05-10T15:00:00.000Z"),
          payment("p4", "E1", -500_000, "2026-06-10T15:00:00.000Z"),
        ],
      }),
      usd,
    );
    // The overpayment earns 0 and is left out.
    expect(earnings.map((e) => [e.bleacherId, e.day, e.currency])).toEqual([
      ["B15", "2026-03-10", "USD"],
      ["B15", "2026-04-10", "USD"],
      ["B15", "2026-06-10", "USD"],
    ]);
    expect(earnings[0].cents).toBeCloseTo(194_750, 6);
    expect(earnings[1].cents).toBeCloseTo(194_750, 6);
    expect(earnings[2].cents).toBeCloseTo(-46_723.65, 2);
  });

  it("E6 (D4): a bleacher earns the price of its type; a type with no line earns nothing", () => {
    // 10 Row x 2 at 3,100 and 7 Row x 1 at 2,200: G = 8,400, paid in full, no discount, no tax.
    const earnings = bleacherEarnings(
      sources({
        events: [event("E6")],
        lines: [line("E6", T10, 2, 310_000), line("E6", T7, 1, 220_000)],
        assigned: [
          assigned("E6", "B10", T10),
          assigned("E6", "B7", T7),
          assigned("E6", "B15", T15),
        ],
        payments: [payment("p1", "E6", 840_000, "2026-03-10T15:00:00.000Z")],
      }),
      usd,
    );
    const byBleacher = Object.fromEntries(earnings.map((e) => [e.bleacherId, e.cents]));
    expect(byBleacher).toEqual({ B10: 310_000, B7: 220_000 });
    // 5,300 of the lines' 8,400 reach a bleacher; the share of the missing second 10-row goes to nobody.
    expect(earnings.reduce((sum, e) => sum + e.cents, 0)).toBe(530_000);
  });

  it("D4: a second bleacher of a type whose line is for one earns the price as well", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E")],
        lines: [line("E", T10, 1, 310_000)],
        assigned: [assigned("E", "B10a", T10), assigned("E", "B10b", T10)],
        payments: [payment("p1", "E", 310_000, "2026-03-10T15:00:00.000Z")],
      }),
      usd,
    );
    expect(earnings.map((e) => [e.bleacherId, e.cents])).toEqual([
      ["B10a", 310_000],
      ["B10b", 310_000],
    ]);
  });

  it("E7 (R7): a bleacher listed twice in one event earns once", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E")],
        lines: [line("E", T10, 1, 310_000)],
        assigned: [assigned("E", "B10", T10), assigned("E", "B10", T10)],
        payments: [payment("p1", "E", 310_000, "2026-03-10T15:00:00.000Z")],
      }),
      usd,
    );
    expect(earnings).toEqual([
      { bleacherId: "B10", day: "2026-03-10", currency: "USD", cents: 310_000 },
    ]);
  });

  it("E7 (R7): a deleted bleacher is not in the assigned rows, so it earns nothing", () => {
    // The query leaves it out; the live bleacher is the only one assigned.
    const earnings = bleacherEarnings(
      sources({
        events: [event("E")],
        lines: [line("E", T10, 2, 310_000)],
        assigned: [assigned("E", "B10-live", T10)],
        payments: [payment("p1", "E", 620_000, "2026-03-10T15:00:00.000Z")],
      }),
      usd,
    );
    expect(earnings.map((e) => e.bleacherId)).toEqual(["B10-live"]);
  });

  it("a bleacher with no type earns nothing", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E")],
        lines: [line("E", T10, 1, 310_000)],
        assigned: [assigned("E", "B-untyped", null), assigned("E", "B10", T10)],
        payments: [payment("p1", "E", 310_000, "2026-03-10T15:00:00.000Z")],
      }),
      usd,
    );
    expect(earnings.map((e) => e.bleacherId)).toEqual(["B10"]);
  });

  it("an event not in `events` (lost, deleted, not booked) earns nothing", () => {
    // R1 is applied by the query: the rows of the event are still around, the event is not.
    const earnings = bleacherEarnings(
      sources({
        events: [],
        lines: [line("GONE", T10, 1, 310_000)],
        assigned: [assigned("GONE", "B10", T10)],
        payments: [payment("p1", "GONE", 310_000, "2026-03-10T15:00:00.000Z")],
      }),
      usd,
    );
    expect(earnings).toEqual([]);
  });

  it("an event with no lines (G = 0) earns nothing, however many payments", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E")],
        lines: [],
        assigned: [assigned("E", "B10", T10)],
        payments: [payment("p1", "E", 310_000, "2026-03-10T15:00:00.000Z")],
      }),
      usd,
    );
    expect(earnings).toEqual([]);
  });

  it("lines that add up to 0 earn nothing", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E")],
        lines: [line("E", T10, 1, 310_000), line("E", null, 1, -310_000)],
        assigned: [assigned("E", "B10", T10)],
        payments: [payment("p1", "E", 310_000, "2026-03-10T15:00:00.000Z")],
      }),
      usd,
    );
    expect(earnings).toEqual([]);
  });

  it("an event with no bleacher line earns nothing, whatever was paid", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E")],
        lines: [line("E", null, 1, 100_000)],
        assigned: [assigned("E", "B10", T10)],
        payments: [payment("p1", "E", 100_000, "2026-03-10T15:00:00.000Z")],
      }),
      usd,
    );
    expect(earnings).toEqual([]);
  });

  it("an event with no bleacher assigned earns nothing: the money goes to nobody", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E")],
        lines: [line("E", T10, 1, 310_000)],
        assigned: [],
        payments: [payment("p1", "E", 310_000, "2026-03-10T15:00:00.000Z")],
      }),
      usd,
    );
    expect(earnings).toEqual([]);
  });

  it("an event with no counted payment earns nothing", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E")],
        lines: [line("E", T10, 1, 310_000)],
        assigned: [assigned("E", "B10", T10)],
        payments: [
          payment("deleted", "E", 310_000, "2026-03-10T15:00:00.000Z", {
            deleted_at: "2026-03-11T10:00:00.000Z",
          }),
        ],
      }),
      usd,
    );
    expect(earnings).toEqual([]);
  });

  it("a deleted payment takes its earnings back at once", () => {
    const base = sources({
      events: [event("E")],
      lines: [line("E", T10, 1, 310_000)],
      assigned: [assigned("E", "B10", T10)],
    });
    const live = bleacherEarnings(
      {
        ...base,
        payments: [payment("p1", "E", 310_000, "2026-03-10T15:00:00.000Z")],
      },
      usd,
    );
    const deleted = bleacherEarnings(
      {
        ...base,
        payments: [
          payment("p1", "E", 310_000, "2026-03-10T15:00:00.000Z", {
            deleted_at: "2026-03-11T10:00:00.000Z",
          }),
        ],
      },
      usd,
    );
    expect(live).toHaveLength(1);
    expect(deleted).toEqual([]);
  });

  it("two events sharing a bleacher: it earns from each, on the days of each", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E-a"), event("E-b")],
        lines: [line("E-a", T10, 1, 310_000), line("E-b", T10, 1, 280_000)],
        assigned: [assigned("E-a", "B10", T10), assigned("E-b", "B10", T10)],
        payments: [
          payment("pa", "E-a", 310_000, "2026-03-10T15:00:00.000Z"),
          payment("pb", "E-b", 140_000, "2026-04-10T15:00:00.000Z"),
        ],
      }),
      usd,
    );
    expect(earnings).toHaveLength(2);
    expect(earnings[0]).toMatchObject({ bleacherId: "B10", day: "2026-03-10", cents: 310_000 });
    expect(earnings[1]).toMatchObject({ bleacherId: "B10", day: "2026-04-10" });
    expect(earnings[1].cents).toBeCloseTo(140_000, 6);
  });

  it("a payment of another event does not count", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E-a"), event("E-b")],
        lines: [line("E-a", T10, 1, 310_000), line("E-b", T7, 1, 220_000)],
        assigned: [assigned("E-a", "B10", T10), assigned("E-b", "B7", T7)],
        payments: [payment("pa", "E-a", 310_000, "2026-03-10T15:00:00.000Z")],
      }),
      usd,
    );
    expect(earnings.map((e) => e.bleacherId)).toEqual(["B10"]);
  });

  it("Canadian and US events side by side: each earning has the currency of its event, and each event counts only its own currency", () => {
    const currencyOf = (e: RoiEventRow): Currency =>
      e.sales_office_uuid === "office-ca" ? "CAD" : "USD";
    const earnings = bleacherEarnings(
      sources({
        events: [
          event("E-ca", { sales_office_uuid: "office-ca", tax_percent: 13 }),
          event("E-us", { sales_office_uuid: "office-us" }),
        ],
        lines: [line("E-ca", T10, 1, 100_000), line("E-us", T7, 1, 220_000)],
        assigned: [assigned("E-ca", "B-ca", T10), assigned("E-us", "B-us", T7)],
        payments: [
          // G of the Canadian event is 113,000: half paid, in CAD. The USD payment does not count.
          payment("ca-ok", "E-ca", 56_500, "2026-03-10T15:00:00.000Z", { currency: "CAD" }),
          payment("ca-wrong", "E-ca", 56_500, "2026-03-11T15:00:00.000Z", { currency: "USD" }),
          // The US event is paid in full in USD; its CAD payment does not count.
          payment("us-ok", "E-us", 220_000, "2026-03-12T15:00:00.000Z", { currency: "USD" }),
          payment("us-wrong", "E-us", 220_000, "2026-03-13T15:00:00.000Z", { currency: "CAD" }),
        ],
      }),
      currencyOf,
    );
    expect(earnings).toHaveLength(2);
    expect(earnings[0]).toMatchObject({ bleacherId: "B-ca", day: "2026-03-10", currency: "CAD" });
    expect(earnings[0].cents).toBeCloseTo(50_000, 6);
    expect(earnings[1]).toEqual({
      bleacherId: "B-us",
      day: "2026-03-12",
      currency: "USD",
      cents: 220_000,
    } satisfies RoiEarning);
  });

  it("uses the tax of the event, so the tax is never revenue", () => {
    // Half of G is paid; G includes 13% tax: the bleacher earns half of its price, not half of G.
    const earnings = bleacherEarnings(
      sources({
        events: [event("E", { tax_percent: 13 })],
        lines: [line("E", T10, 1, 100_000)],
        assigned: [assigned("E", "B10", T10)],
        payments: [payment("p1", "E", 56_500, "2026-03-10T15:00:00.000Z")],
      }),
      usd,
    );
    expect(earnings).toHaveLength(1);
    expect(earnings[0].cents).toBeCloseTo(50_000, 6);
  });

  it("does not change the rows it is given", () => {
    const input = sources({
      events: [E1_EVENT("E1")],
      lines: E1_LINES("E1"),
      assigned: [assigned("E1", "B15", T15)],
      payments: [
        payment("p2", "E1", 1_667_250, "2026-04-10T15:00:00.000Z"),
        payment("p1", "E1", 1_667_250, "2026-03-10T15:00:00.000Z"),
      ],
    });
    const before = JSON.stringify(input);
    bleacherEarnings(input, usd);
    expect(JSON.stringify(input)).toBe(before);
  });
});

// Spec 06 (D26 to D31): an event with no non-deleted line at all shares its contract amount without
// tax equally over every bleacher attached to it, deleted ones included, as its payments arrive.
describe("bleacherEarnings: an event with no line items", () => {
  const D1 = "2026-03-10T15:00:00.000Z";
  const D2 = "2026-04-10T15:00:00.000Z";
  const D3 = "2026-05-10T15:00:00.000Z";
  const forBleacher = (earnings: RoiEarning[], bleacherId: string) =>
    earnings.filter((e) => e.bleacherId === bleacherId);

  it("E19 (D26 to D28): three bleachers share the whole amount equally, as the payments arrive, and the money stops at 100%", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E19", { contract_revenue_cents: 3_070_000 })],
        assigned: [
          // The type is not used: any type, and none, earns the same part.
          assigned("E19", "B1", T10),
          assigned("E19", "B2", T7),
          assigned("E19", "B3", null),
        ],
        attachedCounts: [attachedCount("E19", 3)],
        payments: [
          payment("p1", "E19", 1_000_000, D1),
          payment("p2", "E19", 2_070_000, D2),
          payment("p3", "E19", 50_000, D3),
        ],
      }),
      usd,
    );
    // The third payment is over the total and earns nothing, so it is left out: 2 per bleacher.
    expect(earnings).toHaveLength(6);
    for (const id of ["B1", "B2", "B3"]) {
      const own = forBleacher(earnings, id);
      expect(own.map((e) => [e.day, e.currency])).toEqual([
        ["2026-03-10", "USD"],
        ["2026-04-10", "USD"],
      ]);
      expect(own[0].cents).toBeCloseTo(333_333.33, 2);
      expect(own[1].cents).toBeCloseTo(690_000, 2);
    }
    expect(earnings.reduce((sum, e) => sum + e.cents, 0)).toBeCloseTo(3_070_000, 4);
  });

  it("E20 (tax): the part is the amount without the tax, and half of the total paid earns half of it", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E20", { contract_revenue_cents: 3_334_500, tax_amount_cents: 247_000 })],
        assigned: [
          assigned("E20", "B1", T10),
          assigned("E20", "B2", T10),
          assigned("E20", "B3", T10),
        ],
        attachedCounts: [attachedCount("E20", 3)],
        // 1,667,250 is half of G = 3,334,500.
        payments: [payment("p1", "E20", 1_667_250, D1)],
      }),
      usd,
    );
    // A = 3,087,500; each of three parts is 1,029,166.67; half of it is 514,583.33.
    expect(earnings).toHaveLength(3);
    for (const e of earnings) expect(e.cents).toBeCloseTo(514_583.33, 2);
  });

  it("E21 (tax by percent): with no tax amount the tax is backed out of the total with the percent", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E21", { contract_revenue_cents: 1_130_000, tax_percent: 13 })],
        assigned: [assigned("E21", "B1", T10), assigned("E21", "B2", T10)],
        attachedCounts: [attachedCount("E21", 2)],
        payments: [payment("p1", "E21", 1_130_000, D1)],
      }),
      usd,
    );
    // The tax is 130,000 and A = 1,000,000: two bleachers paid in full earn 500,000 each.
    expect(earnings.map((e) => [e.bleacherId, e.cents])).toEqual([
      ["B1", 500_000],
      ["B2", 500_000],
    ]);
  });

  it("E22 (D29): a deleted attached bleacher keeps its part, and the part goes to nobody", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E22", { contract_revenue_cents: 3_000_000 })],
        // The assigned query leaves the deleted bleacher out; the count includes it.
        assigned: [assigned("E22", "B1", T10), assigned("E22", "B2", T10)],
        attachedCounts: [attachedCount("E22", 3)],
        payments: [payment("p1", "E22", 3_000_000, D1)],
      }),
      usd,
    );
    // Divided by the live ones only it would be 1,500,000 each.
    expect(earnings.map((e) => [e.bleacherId, e.cents])).toEqual([
      ["B1", 1_000_000],
      ["B2", 1_000_000],
    ]);
  });

  it("E23: a refund earns a negative amount, and the share goes 1.0 then 0.8", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E23", { contract_revenue_cents: 3_000_000 })],
        assigned: [
          assigned("E23", "B1", T10),
          assigned("E23", "B2", T10),
          assigned("E23", "B3", T10),
        ],
        attachedCounts: [attachedCount("E23", 3)],
        payments: [payment("p1", "E23", 3_000_000, D1), payment("p2", "E23", -600_000, D2)],
      }),
      usd,
    );
    expect(earnings).toHaveLength(6);
    for (const id of ["B1", "B2", "B3"]) {
      const own = forBleacher(earnings, id);
      expect(own[0].cents).toBeCloseTo(1_000_000, 4);
      expect(own[1].cents).toBeCloseTo(-200_000, 4);
      expect(own[1].day).toBe("2026-04-10");
    }
  });

  it("E24: an event with one service line is not an event with no line items, and earns nothing as before", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E24", { contract_revenue_cents: 3_000_000 })],
        lines: [line("E24", null, 1, 100_000)],
        assigned: [assigned("E24", "B1", T10)],
        attachedCounts: [attachedCount("E24", 1)],
        payments: [payment("p1", "E24", 100_000, D1)],
      }),
      usd,
    );
    expect(earnings).toEqual([]);
  });

  it("with a bleacher line the event follows spec 02 and its contract amount is not used", () => {
    // A line was added later: the event leaves the no-line rule at once (§4).
    const earnings = bleacherEarnings(
      sources({
        events: [event("E", { contract_revenue_cents: 3_000_000 })],
        lines: [line("E", T10, 1, 100_000)],
        assigned: [assigned("E", "B10", T10), assigned("E", "B7", T7)],
        attachedCounts: [attachedCount("E", 2)],
        payments: [payment("p1", "E", 100_000, D1)],
      }),
      usd,
    );
    expect(earnings).toEqual([
      { bleacherId: "B10", day: "2026-03-10", currency: "USD", cents: 100_000 },
    ]);
  });

  describe("E25: nothing to share", () => {
    const base = (over: Partial<RoiEventRow>, parts: Partial<RevenueSources> = {}) =>
      bleacherEarnings(
        sources({
          events: [event("E", over)],
          assigned: [assigned("E", "B1", T10), assigned("E", "B2", T10)],
          attachedCounts: [attachedCount("E", 2)],
          payments: [payment("p1", "E", 500_000, D1)],
          ...parts,
        }),
        usd,
      );

    it.each([
      ["empty", null],
      ["0", 0],
      ["negative", -500_000],
    ])("a contract amount that is %s earns nothing, whatever was paid", (_label, amount) => {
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

  describe("E26 (D30): the currency is the event's, as before", () => {
    const currencyOf = (e: RoiEventRow): Currency =>
      e.sales_office_uuid === "office-ca" ? "CAD" : "USD";
    const run = (office: string | null) =>
      bleacherEarnings(
        sources({
          events: [event("E", { sales_office_uuid: office, contract_revenue_cents: 1_000_000 })],
          assigned: [assigned("E", "B1", T10), assigned("E", "B2", T10)],
          attachedCounts: [attachedCount("E", 2)],
          payments: [
            payment("usd", "E", 500_000, D1, { currency: "USD" }),
            payment("cad", "E", 500_000, D2, { currency: "CAD" }),
          ],
        }),
        currencyOf,
      );

    it("an event with no sales office is USD: a USD payment counts and a CAD payment does not", () => {
      const earnings = run(null);
      expect(earnings.map((e) => [e.bleacherId, e.day, e.currency, e.cents])).toEqual([
        ["B1", "2026-03-10", "USD", 250_000],
        ["B2", "2026-03-10", "USD", 250_000],
      ]);
    });

    it("an event of a CAD office is CAD: it is the other way round", () => {
      const earnings = run("office-ca");
      expect(earnings.map((e) => [e.bleacherId, e.day, e.currency, e.cents])).toEqual([
        ["B1", "2026-04-10", "CAD", 250_000],
        ["B2", "2026-04-10", "CAD", 250_000],
      ]);
    });
  });

  it("a bleacher listed twice in one event is one earner, and the count of attached bleachers is the divisor", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E", { contract_revenue_cents: 1_000_000 })],
        assigned: [assigned("E", "B1", T10), assigned("E", "B1", T10)],
        attachedCounts: [attachedCount("E", 1)],
        payments: [payment("p1", "E", 1_000_000, D1)],
      }),
      usd,
    );
    expect(earnings).toEqual([
      { bleacherId: "B1", day: "2026-03-10", currency: "USD", cents: 1_000_000 },
    ]);
  });

  it("two such events share a bleacher: it earns from each, on the days of each", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [
          event("E-a", { contract_revenue_cents: 1_000_000 }),
          event("E-b", { contract_revenue_cents: 600_000 }),
        ],
        assigned: [
          assigned("E-a", "B1", T10),
          assigned("E-a", "B2", T10),
          assigned("E-b", "B1", T10),
        ],
        attachedCounts: [attachedCount("E-a", 2), attachedCount("E-b", 1)],
        payments: [payment("pa", "E-a", 1_000_000, D1), payment("pb", "E-b", 300_000, D2)],
      }),
      usd,
    );
    // B1 gets 500,000 from E-a on the 10th of March and half of 600,000 from E-b on the 10th of April.
    expect(forBleacher(earnings, "B1").map((e) => [e.day, e.cents])).toEqual([
      ["2026-03-10", 500_000],
      ["2026-04-10", 300_000],
    ]);
    expect(forBleacher(earnings, "B2").map((e) => [e.day, e.cents])).toEqual([
      ["2026-03-10", 500_000],
    ]);
  });

  it("a payment that is deleted or not succeeded earns nothing", () => {
    const earnings = bleacherEarnings(
      sources({
        events: [event("E", { contract_revenue_cents: 1_000_000 })],
        assigned: [assigned("E", "B1", T10)],
        attachedCounts: [attachedCount("E", 1)],
        payments: [
          payment("deleted", "E", 1_000_000, D1, { deleted_at: "2026-03-11T10:00:00.000Z" }),
          payment("pending", "E", 1_000_000, D2, { status: "pending" }),
          payment("failed", "E", 1_000_000, D3, { status: "failed" }),
        ],
      }),
      usd,
    );
    expect(earnings).toEqual([]);
  });

  it("the divisor is never below the number of live earners: a count that lags behind is not trusted", () => {
    // The two queries are separate, so the count may say 1 while two live bleachers are listed.
    const lagging = bleacherEarnings(
      sources({
        events: [event("E", { contract_revenue_cents: 1_000_000 })],
        assigned: [assigned("E", "B1", T10), assigned("E", "B2", T10)],
        attachedCounts: [attachedCount("E", 1)],
        payments: [payment("p1", "E", 1_000_000, D1)],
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
        payments: [payment("p1", "E", 1_000_000, D1)],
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
        payments: [payment("p1", "E", 1_000_000, D1)],
      }),
      usd,
    );
    expect(earnings.map((e) => [e.bleacherId, e.cents])).toEqual([["B1", 500_000]]);
  });

  it("does not change the rows it is given", () => {
    const input = sources({
      events: [event("E", { contract_revenue_cents: 3_070_000 })],
      assigned: [assigned("E", "B1", T10), assigned("E", "B2", null)],
      attachedCounts: [attachedCount("E", 3)],
      payments: [payment("p2", "E", 2_070_000, D2), payment("p1", "E", 1_000_000, D1)],
    });
    const before = JSON.stringify(input);
    bleacherEarnings(input, usd);
    expect(JSON.stringify(input)).toBe(before);
  });
});

// docs/specs/accountant-roi-07-breakdown.md §1 (R15, R21) and §3 (B1, B2, B4): the rows behind the
// modal. A row is one counted payment for one bleacher of its event; a row of 0 is kept (D35), and a
// payment the numbers do not count is not a row (D37).
describe("bleacherEarningRows (R15)", () => {
  const MAR_3 = "2031-03-03T17:00:00.000Z";
  const APR_9 = "2031-04-09T17:00:00.000Z";
  const MAY_2 = "2031-05-02T17:00:00.000Z";
  const JUN_1 = "2031-06-01T17:00:00.000Z";

  const rowsOf = (parts: Partial<RevenueSources>, currencyOf: (e: RoiEventRow) => Currency = usd) =>
    bleacherEarningRows(sources(parts), currencyOf);

  /** The event of B1: total with tax 33,345, the 15-row is 3,895. */
  const b1 = (extra: Partial<RevenueSources> = {}): Partial<RevenueSources> => ({
    events: [E1_EVENT("E1", { event_name: "Spring Fair" })],
    lines: E1_LINES("E1"),
    assigned: [assigned("E1", "B15", T15)],
    payments: [
      payment("p1", "E1", 1_667_250, MAR_3),
      payment("p2", "E1", 1_667_250, APR_9),
      payment("p3", "E1", 100_000, MAY_2),
    ],
    ...extra,
  });

  it("B1: one row for each payment, the one that came after full payment earns $0", () => {
    const rows = rowsOf(b1());
    expect(rows).toEqual([
      {
        bleacherId: "B15",
        eventId: "E1",
        eventName: "Spring Fair",
        paymentId: "p1",
        day: "2031-03-03",
        currency: "USD",
        paymentCents: 1_667_250,
        cents: expect.closeTo(194_750, 6),
      },
      {
        bleacherId: "B15",
        eventId: "E1",
        eventName: "Spring Fair",
        paymentId: "p2",
        day: "2031-04-09",
        currency: "USD",
        paymentCents: 1_667_250,
        cents: expect.closeTo(194_750, 6),
      },
      {
        bleacherId: "B15",
        eventId: "E1",
        eventName: "Spring Fair",
        paymentId: "p3",
        day: "2031-05-02",
        currency: "USD",
        paymentCents: 100_000,
        cents: 0,
      },
    ]);
    expect(rows.reduce((sum, r) => sum + r.cents, 0)).toBeCloseTo(389_500, 6);
  });

  it("B2: a refund is a row with a negative payment and a negative earning", () => {
    const rows = rowsOf(
      b1({
        payments: [
          payment("p1", "E1", 1_667_250, MAR_3),
          payment("p2", "E1", 1_667_250, APR_9),
          payment("p3", "E1", 100_000, MAY_2),
          payment("p4", "E1", -500_000, JUN_1),
        ],
      }),
    );
    expect(rows).toHaveLength(4);
    expect(rows[3]).toMatchObject({ paymentId: "p4", day: "2031-06-01", paymentCents: -500_000 });
    expect(rows[3].cents).toBeCloseTo(-46_723.65, 2);
    expect(rows.reduce((sum, r) => sum + r.cents, 0)).toBeCloseTo(342_776.35, 2);
  });

  it("B4: a bleacher that earns nothing from the event has a row of $0 for each payment", () => {
    // 10 Row x 2 at 3,100 and 7 Row x 1 at 2,200 (E6): G = 8,400, paid in full by two payments. The
    // 15-row has no line of its type.
    const rows = rowsOf({
      events: [event("E6", { event_name: "Fall Classic" })],
      lines: [line("E6", T10, 2, 310_000), line("E6", T7, 1, 220_000)],
      assigned: [assigned("E6", "B15", T15)],
      payments: [payment("p1", "E6", 420_000, MAR_3), payment("p2", "E6", 420_000, APR_9)],
    });
    expect(rows.map((r) => [r.paymentId, r.paymentCents, r.cents])).toEqual([
      ["p1", 420_000, 0],
      ["p2", 420_000, 0],
    ]);
  });

  it("B4: every bleacher of the event gets its own row for the payment, the earners and the one that earns nothing", () => {
    const rows = rowsOf({
      events: [event("E6")],
      lines: [line("E6", T10, 2, 310_000), line("E6", T7, 1, 220_000)],
      assigned: [assigned("E6", "B10", T10), assigned("E6", "B7", T7), assigned("E6", "B15", T15)],
      payments: [payment("p1", "E6", 840_000, MAR_3)],
    });
    expect(rows.map((r) => [r.bleacherId, r.cents])).toEqual([
      ["B10", 310_000],
      ["B7", 220_000],
      ["B15", 0],
    ]);
  });

  describe("a counted payment that earns nothing is a row of 0 (D35)", () => {
    it("a bleacher with no type", () => {
      const rows = rowsOf({
        events: [event("E")],
        lines: [line("E", T10, 1, 310_000)],
        assigned: [assigned("E", "B-untyped", null)],
        payments: [payment("p1", "E", 310_000, MAR_3)],
      });
      expect(rows.map((r) => [r.bleacherId, r.paymentId, r.cents])).toEqual([
        ["B-untyped", "p1", 0],
      ]);
    });

    it("an event whose lines add up to 0: nothing to share (R4)", () => {
      const rows = rowsOf({
        events: [event("E")],
        lines: [line("E", T10, 1, 310_000), line("E", null, 1, -310_000)],
        assigned: [assigned("E", "B10", T10)],
        payments: [payment("p1", "E", 310_000, MAR_3)],
      });
      expect(rows.map((r) => [r.bleacherId, r.paymentId, r.cents])).toEqual([["B10", "p1", 0]]);
    });

    it("an event with only service lines: no price for any bleacher", () => {
      const rows = rowsOf({
        events: [event("E")],
        lines: [line("E", null, 1, 100_000)],
        assigned: [assigned("E", "B10", T10)],
        payments: [payment("p1", "E", 100_000, MAR_3)],
      });
      expect(rows.map((r) => [r.bleacherId, r.paymentId, r.cents])).toEqual([["B10", "p1", 0]]);
    });

    it("a payment above 100% of the event", () => {
      const rows = rowsOf(b1());
      expect(rows.at(-1)).toMatchObject({ paymentId: "p3", cents: 0 });
    });

    it("an event with no line items and no contract amount (R4b)", () => {
      const rows = rowsOf({
        events: [event("E", { contract_revenue_cents: null })],
        assigned: [assigned("E", "B10", T10)],
        attachedCounts: [attachedCount("E", 1)],
        payments: [payment("p1", "E", 100_000, MAR_3)],
      });
      expect(rows.map((r) => [r.bleacherId, r.paymentId, r.cents])).toEqual([["B10", "p1", 0]]);
    });

    it("an event with no line items and a tax as large as its contract amount", () => {
      const rows = rowsOf({
        events: [event("E", { contract_revenue_cents: 1_000_000, tax_amount_cents: 1_000_000 })],
        assigned: [assigned("E", "B10", T10)],
        attachedCounts: [attachedCount("E", 1)],
        payments: [payment("p1", "E", 100_000, MAR_3)],
      });
      expect(rows.map((r) => [r.paymentId, r.cents])).toEqual([["p1", 0]]);
    });

    it("a refund on a bleacher that earns nothing is a row of 0, not of -0", () => {
      const rows = rowsOf({
        events: [event("E")],
        lines: [line("E", T10, 1, 310_000)],
        assigned: [assigned("E", "B-untyped", null)],
        payments: [payment("p1", "E", 310_000, MAR_3), payment("p2", "E", -100_000, APR_9)],
      });
      expect(rows.map((r) => Object.is(r.cents, 0))).toEqual([true, true]);
    });
  });

  describe("a payment the numbers do not count is not a row (D37, R5)", () => {
    const only = (p: ReturnType<typeof payment>) =>
      rowsOf(b1({ payments: [payment("ok", "E1", 1_667_250, MAR_3), p] })).map((r) => r.paymentId);

    it("a deleted payment", () => {
      expect(
        only(payment("x", "E1", 1_000, APR_9, { deleted_at: "2031-04-10T10:00:00.000Z" })),
      ).toEqual(["ok"]);
    });

    it.each(["pending", "failed", "canceled", "refunded"])("a %s payment", (status) => {
      expect(only(payment("x", "E1", 1_000, APR_9, { status }))).toEqual(["ok"]);
    });

    it("a payment in another currency than the event's", () => {
      expect(only(payment("x", "E1", 1_000, APR_9, { currency: "CAD" }))).toEqual(["ok"]);
    });

    it("a payment whose day cannot be read", () => {
      expect(
        only(payment("x", "E1", 1_000, APR_9, { paid_at: "not a date", created_at: "not a date" })),
      ).toEqual(["ok"]);
    });

    it("a payment of another event", () => {
      expect(only(payment("x", "E-other", 1_000, APR_9))).toEqual(["ok"]);
    });
  });

  describe("an event or a bleacher that is not counted has no rows (R20)", () => {
    it("an event that is not in `events`: not booked, unsigned changes, or deleted", () => {
      const rows = rowsOf(b1({ events: [] }));
      expect(rows).toEqual([]);
    });

    it("a deleted bleacher is not in the assigned rows, so it has no row", () => {
      const rows = rowsOf(b1({ assigned: [assigned("E1", "B-live", T15)] }));
      expect(new Set(rows.map((r) => r.bleacherId))).toEqual(new Set(["B-live"]));
    });

    it("an event with no live bleacher has no rows: the money goes to nobody", () => {
      expect(rowsOf(b1({ assigned: [] }))).toEqual([]);
    });

    it("an event with no counted payment has no rows", () => {
      expect(rowsOf(b1({ payments: [] }))).toEqual([]);
    });
  });

  describe("events with no line items (spec 06)", () => {
    it("one row for each payment and bleacher, equal parts, and the payment over 100% is a row of 0", () => {
      const rows = rowsOf({
        events: [event("E19", { event_name: "No lines", contract_revenue_cents: 3_070_000 })],
        assigned: [
          assigned("E19", "B1", T10),
          assigned("E19", "B2", T7),
          assigned("E19", "B3", null),
        ],
        attachedCounts: [attachedCount("E19", 3)],
        payments: [
          payment("p1", "E19", 1_000_000, MAR_3),
          payment("p2", "E19", 2_070_000, APR_9),
          payment("p3", "E19", 50_000, MAY_2),
        ],
      });
      expect(rows).toHaveLength(9);
      expect(rows.filter((r) => r.paymentId === "p3").every((r) => r.cents === 0)).toBe(true);
      const first = rows.filter((r) => r.paymentId === "p1");
      expect(first.map((r) => r.bleacherId)).toEqual(["B1", "B2", "B3"]);
      for (const r of first) {
        expect(r.cents).toBeCloseTo(333_333.33, 2);
        expect(r.eventName).toBe("No lines");
        expect(r.paymentCents).toBe(1_000_000);
      }
    });

    it("a deleted attached bleacher keeps its part: its payment rows are not in the live bleachers' rows", () => {
      const rows = rowsOf({
        events: [event("E22", { contract_revenue_cents: 3_000_000 })],
        assigned: [assigned("E22", "B1", T10), assigned("E22", "B2", T10)],
        attachedCounts: [attachedCount("E22", 3)],
        payments: [payment("p1", "E22", 3_000_000, MAR_3)],
      });
      expect(rows.map((r) => [r.bleacherId, r.cents])).toEqual([
        ["B1", 1_000_000],
        ["B2", 1_000_000],
      ]);
    });
  });

  describe("the fields of a row", () => {
    it("carries the event's id and name, and null for an event with no name", () => {
      const named = rowsOf(b1());
      expect(named.every((r) => r.eventId === "E1" && r.eventName === "Spring Fair")).toBe(true);
      const unnamed = rowsOf(b1({ events: [E1_EVENT("E1")] }));
      expect(unnamed.every((r) => r.eventName === null)).toBe(true);
    });

    it("carries the payment as it is, in the event's currency, and the Toronto day of its paid_at", () => {
      const currencyOf = (e: RoiEventRow): Currency =>
        e.sales_office_uuid === "office-ca" ? "CAD" : "USD";
      const rows = rowsOf(
        {
          events: [event("E", { sales_office_uuid: "office-ca" })],
          lines: [line("E", T10, 1, 100_000)],
          assigned: [assigned("E", "B10", T10)],
          // 03:00 UTC on Nov 10 is still Nov 9 in Toronto (D5).
          payments: [
            payment("p1", "E", 100_000, "2031-11-10T03:00:00.000Z", { currency: "CAD" }),
            payment("usd", "E", 100_000, "2031-11-11T03:00:00.000Z", { currency: "USD" }),
          ],
        },
        currencyOf,
      );
      expect(rows).toEqual([
        {
          bleacherId: "B10",
          eventId: "E",
          eventName: null,
          paymentId: "p1",
          day: "2031-11-09",
          currency: "CAD",
          paymentCents: 100_000,
          cents: 100_000,
        },
      ]);
    });

    it("lists the payments in the order they arrived, not the order they were given", () => {
      const rows = rowsOf(
        b1({
          payments: [
            payment("late", "E1", 1_667_250, APR_9),
            payment("early", "E1", 1_667_250, MAR_3),
          ],
        }),
      );
      expect(rows.map((r) => r.paymentId)).toEqual(["early", "late"]);
    });

    it("lists a bleacher attached twice to one event once for each payment", () => {
      const rows = rowsOf(
        b1({ assigned: [assigned("E1", "B15", T15), assigned("E1", "B15", T15)] }),
      );
      expect(rows.map((r) => r.paymentId)).toEqual(["p1", "p2", "p3"]);
    });
  });

  it("does not change the rows it is given", () => {
    const input = sources(b1());
    const before = JSON.stringify(input);
    bleacherEarningRows(input, usd);
    expect(JSON.stringify(input)).toBe(before);
  });
});

describe("toEarnings (R21)", () => {
  const row = (over: Partial<RoiEarningRow>): RoiEarningRow => ({
    bleacherId: "B1",
    eventId: "E",
    eventName: "Event",
    paymentId: "p",
    day: "2031-03-03",
    currency: "USD",
    paymentCents: 1_000,
    cents: 500,
    ...over,
  });

  it("keeps the rows with cents other than 0, as RoiEarning, in their order", () => {
    const earnings = toEarnings([
      row({ paymentId: "a", cents: 500, day: "2031-03-03" }),
      row({ paymentId: "b", cents: 0 }),
      row({ paymentId: "c", cents: -250, day: "2031-04-04", currency: "CAD", bleacherId: "B2" }),
      row({ paymentId: "d", cents: -0 }),
    ]);
    expect(earnings).toEqual([
      { bleacherId: "B1", day: "2031-03-03", currency: "USD", cents: 500 },
      { bleacherId: "B2", day: "2031-04-04", currency: "CAD", cents: -250 },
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
});

describe("R21: bleacherEarnings returns what it returned before", () => {
  const currencyOf = (e: RoiEventRow): Currency =>
    e.sales_office_uuid === "office-ca" ? "CAD" : "USD";

  it("toEarnings(bleacherEarningRows(x)) equals bleacherEarnings(x) on every sources this file builds", () => {
    // The tests above built these; a guard against running this test alone.
    expect(BUILT.length).toBeGreaterThan(20);
    for (const built of BUILT) {
      expect(toEarnings(bleacherEarningRows(built, currencyOf))).toEqual(
        bleacherEarnings(built, currencyOf),
      );
    }
  });

  it("bleacherEarnings leaves out every row of 0 and nothing else", () => {
    for (const built of BUILT) {
      const rows = bleacherEarningRows(built, currencyOf);
      const earnings = bleacherEarnings(built, currencyOf);
      expect(earnings).toHaveLength(rows.filter((r) => r.cents !== 0).length);
      expect(earnings.every((e) => e.cents !== 0)).toBe(true);
    }
  });
});
