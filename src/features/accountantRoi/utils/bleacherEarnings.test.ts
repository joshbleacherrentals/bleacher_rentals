import { describe, expect, it } from "vitest";
import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import {
  bleacherEarnings,
  type RevenueSources,
  type RoiAssignedBleacherRow,
  type RoiEarning,
  type RoiEventRow,
} from "./bleacherEarnings";
import type { RoiLineRow } from "./eventPrices";
import type { RoiPaymentRow } from "./paymentShares";

// docs/specs/accountant-roi-02-revenue.md §1 (R1, R4, R7) and §3 (E5 to E7). Cents everywhere.

const T15 = "type-15-row";
const T10 = "type-10-row";
const T7 = "type-7-row";

const usd = (): Currency => "USD";

function event(id: string, overrides: Partial<RoiEventRow> = {}): RoiEventRow {
  return { id, sales_office_uuid: null, tax_percent: null, tax_amount_cents: null, ...overrides };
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

const sources = (parts: Partial<RevenueSources>): RevenueSources => ({
  events: [],
  lines: [],
  assigned: [],
  payments: [],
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
