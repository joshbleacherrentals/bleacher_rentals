import { describe, it, expect } from "vitest";
import type {
  ReceivableInstallmentRow,
  ReceivablePaymentRow,
} from "@/features/quotesAndBookings/utils/accountsReceivable";
import { computeCollectionsBalances, type CollectionsBalancesInput } from "./collectionsBalances";
import { amountTypeOf } from "./collectionsSort";
import {
  buildDepositOverdueDays,
  depositOverdueDays,
  type DepositOverdueEventRow,
} from "./depositOverdue";

/**
 * "Deposit overdue" is the Deposits list of the Collections tab
 * (`amountTypeOf` === "deposits": something is overdue, but less than what is still to be paid).
 * It adds no rule of its own, so every case here is worked out by hand from that rule and then
 * also checked against `amountTypeOf`.
 */

const TODAY = "2026-11-15";
const YESTERDAY = "2026-11-14";
const TOMORROW = "2026-11-16";
const EVENT_ID = "e0000000-0000-4000-8000-000000000001";

function installment(
  n: number,
  dueDate: string,
  bps: number,
  eventId = EVENT_ID,
): ReceivableInstallmentRow {
  return {
    id: `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    event_uuid: eventId,
    due_date: dueDate,
    percentage_bps: bps,
  };
}

let paymentSeq = 0;
function payment(
  amountCents: number,
  overrides: Partial<ReceivablePaymentRow> = {},
): ReceivablePaymentRow {
  paymentSeq += 1;
  return {
    id: `b0000000-0000-4000-8000-${String(paymentSeq).padStart(12, "0")}`,
    event_uuid: EVENT_ID,
    installment_id: null,
    amount_cents: amountCents,
    currency: "USD",
    status: "succeeded",
    paid_at: null,
    created_at: "2026-01-01T00:00:00+00:00",
    deleted_at: null,
    ...overrides,
  };
}

/** A quote of 3000 cents: a deposit of 1500 and a final payment of 1500 in the far future. */
function input(overrides: Partial<CollectionsBalancesInput> = {}): CollectionsBalancesInput {
  return {
    event: {
      event_start: "2027-06-01",
      booked_at: "2026-09-01T12:00:00+00:00",
      tax_percent: null,
      tax_amount_cents: null,
    },
    lineTotalCents: 3000,
    installments: [installment(1, YESTERDAY, 5000), installment(2, "2027-05-01", 5000)],
    payments: [],
    currency: "USD",
    today: TODAY,
    ...overrides,
  };
}

describe("depositOverdueDays: when the deposit is overdue", () => {
  it("is overdue the day after it was due, with 1 day overdue", () => {
    expect(depositOverdueDays(input())).toBe(1);
  });

  it("is overdue on the day it is due, with 0 days overdue", () => {
    const i = input({
      installments: [installment(1, TODAY, 5000), installment(2, "2027-05-01", 5000)],
    });
    expect(depositOverdueDays(i)).toBe(0);
  });

  it("is not overdue the day before it is due", () => {
    const i = input({
      installments: [installment(1, TOMORROW, 5000), installment(2, "2027-05-01", 5000)],
    });
    expect(depositOverdueDays(i)).toBeNull();
  });

  it("counts the days from the oldest unpaid installment", () => {
    const i = input({
      installments: [installment(1, "2026-11-05", 5000), installment(2, "2027-05-01", 5000)],
    });
    expect(depositOverdueDays(i)).toBe(10);
  });
});

describe("depositOverdueDays: payments", () => {
  it("stays overdue when the deposit is only partly paid", () => {
    const i = input({ payments: [payment(500, { installment_id: installment(1, "", 0).id })] });
    expect(depositOverdueDays(i)).toBe(1);
  });

  it("is not overdue once the deposit is paid in full", () => {
    const i = input({ payments: [payment(1500, { installment_id: installment(1, "", 0).id })] });
    expect(depositOverdueDays(i)).toBeNull();
  });

  it("is not overdue when everything is paid", () => {
    expect(depositOverdueDays(input({ payments: [payment(3000)] }))).toBeNull();
  });

  it("ignores a soft-deleted payment: the deposit is still overdue", () => {
    const i = input({
      payments: [payment(1500, { deleted_at: "2026-11-10T00:00:00+00:00" })],
    });
    expect(depositOverdueDays(i)).toBe(1);
  });

  it("ignores a payment that did not succeed: the deposit is still overdue", () => {
    const i = input({ payments: [payment(1500, { status: "pending" })] });
    expect(depositOverdueDays(i)).toBe(1);
  });
});

describe("depositOverdueDays: the same split as the Deposits list of Collections", () => {
  it("has no deposit when there is no payment schedule (the whole balance is overdue: Collections)", () => {
    const i = input({
      installments: [],
      event: {
        event_start: YESTERDAY,
        booked_at: "2026-09-01T12:00:00+00:00",
        tax_percent: null,
        tax_amount_cents: null,
      },
    });
    expect(depositOverdueDays(i)).toBeNull();
  });

  it("has no deposit when the whole balance is overdue (Collections, not Deposits)", () => {
    const i = input({
      installments: [installment(1, "2026-11-01", 5000), installment(2, YESTERDAY, 5000)],
    });
    expect(depositOverdueDays(i)).toBeNull();
  });

  it("marks a later installment that is overdue while the last one is not (Deposits list)", () => {
    const i = input({
      lineTotalCents: 3000,
      installments: [
        installment(1, "2026-10-01", 3333),
        installment(2, "2026-11-01", 3333),
        installment(3, "2026-12-01", 3334),
      ],
      payments: [payment(1000, { installment_id: installment(1, "", 0).id })],
    });
    expect(depositOverdueDays(i)).toBe(14);
  });

  it("is not overdue for a quote with no total (nothing is owed)", () => {
    expect(depositOverdueDays(input({ lineTotalCents: 0 }))).toBeNull();
  });

  it.each([
    ["deposit due yesterday", input()],
    ["deposit due tomorrow", input({ installments: [installment(1, TOMORROW, 5000)] })],
    ["fully paid", input({ payments: [payment(3000)] })],
    [
      "no schedule, started yesterday",
      input({
        installments: [],
        event: {
          event_start: YESTERDAY,
          booked_at: "2026-09-01T12:00:00+00:00",
          tax_percent: null,
          tax_amount_cents: null,
        },
      }),
    ],
    [
      "whole balance overdue",
      input({ installments: [installment(1, YESTERDAY, 5000), installment(2, YESTERDAY, 5000)] }),
    ],
  ])("agrees with amountTypeOf for: %s", (_name, i) => {
    const balances = computeCollectionsBalances(i);
    const isDeposit = amountTypeOf(balances) === "deposits";
    expect(depositOverdueDays(i) !== null).toBe(isDeposit);
    if (isDeposit) expect(depositOverdueDays(i)).toBe(balances.daysOverdue);
  });
});

describe("buildDepositOverdueDays: every event of the screen in one pass", () => {
  const OTHER_ID = "e0000000-0000-4000-8000-000000000002";
  const THIRD_ID = "e0000000-0000-4000-8000-000000000003";

  const event = (id: string, officeId: string | null = null): DepositOverdueEventRow => ({
    event_uuid: id,
    event_start: "2027-06-01",
    booked_at: "2026-09-01T12:00:00+00:00",
    tax_percent: null,
    tax_amount_cents: null,
    sales_office_uuid: officeId,
  });

  it("returns only the events whose deposit is overdue, with their days", () => {
    const result = buildDepositOverdueDays(
      {
        events: [event(EVENT_ID), event(OTHER_ID), event(THIRD_ID)],
        lineTotals: [
          { event_uuid: EVENT_ID, line_total_cents: 3000 },
          { event_uuid: OTHER_ID, line_total_cents: 3000 },
          { event_uuid: THIRD_ID, line_total_cents: 3000 },
        ],
        installments: [
          installment(1, YESTERDAY, 5000, EVENT_ID),
          installment(2, "2027-05-01", 5000, EVENT_ID),
          installment(3, TOMORROW, 5000, OTHER_ID),
          installment(4, "2027-05-01", 5000, OTHER_ID),
          installment(5, "2026-11-10", 5000, THIRD_ID),
          installment(6, "2027-05-01", 5000, THIRD_ID),
        ],
        payments: [],
      },
      TODAY,
      () => "USD",
    );
    expect([...result.entries()].sort()).toEqual([
      [EVENT_ID, 1],
      [THIRD_ID, 5],
    ]);
  });

  it("keeps the payments of one event away from another", () => {
    const result = buildDepositOverdueDays(
      {
        events: [event(EVENT_ID), event(OTHER_ID)],
        lineTotals: [
          { event_uuid: EVENT_ID, line_total_cents: 3000 },
          { event_uuid: OTHER_ID, line_total_cents: 3000 },
        ],
        installments: [
          installment(1, YESTERDAY, 5000, EVENT_ID),
          installment(2, "2027-05-01", 5000, EVENT_ID),
          installment(3, YESTERDAY, 5000, OTHER_ID),
          installment(4, "2027-05-01", 5000, OTHER_ID),
        ],
        // The deposit of OTHER_ID is paid; EVENT_ID's is not.
        payments: [
          payment(1500, { event_uuid: OTHER_ID, installment_id: installment(3, "", 0).id }),
        ],
      },
      TODAY,
      () => "USD",
    );
    expect([...result.keys()]).toEqual([EVENT_ID]);
  });

  it("treats an event with no line items as owing nothing", () => {
    const result = buildDepositOverdueDays(
      {
        events: [event(EVENT_ID)],
        lineTotals: [],
        installments: [installment(1, YESTERDAY, 5000)],
        payments: [],
      },
      TODAY,
      () => "USD",
    );
    expect(result.size).toBe(0);
  });

  it("asks for each event's currency by its row", () => {
    const seen: (string | null)[] = [];
    buildDepositOverdueDays(
      {
        events: [event(EVENT_ID, "office-1")],
        lineTotals: [{ event_uuid: EVENT_ID, line_total_cents: 3000 }],
        installments: [installment(1, YESTERDAY, 5000)],
        payments: [],
      },
      TODAY,
      (row) => {
        seen.push(row.sales_office_uuid);
        return "CAD";
      },
    );
    expect(seen).toEqual(["office-1"]);
  });
});
