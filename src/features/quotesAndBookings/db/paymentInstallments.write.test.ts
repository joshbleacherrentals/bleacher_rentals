import { describe, it, expect, vi, beforeEach } from "vitest";

// What is under test is what the schedule save writes, and that the schedule and its Log rows
// travel in ONE transaction (docs/specs/payment-schedule-admin-accountant-edit.md §3.3). The batch
// executor and the reads are captured; the SQL is only compiled.
const { executeBatch, getAll } = vi.hoisted(() => ({ executeBatch: vi.fn(), getAll: vi.fn() }));

vi.mock("@/lib/powersync/typedQuery", () => ({
  typedExecuteBatch: (statements: unknown) => executeBatch(statements),
  typedGetAll: (compiled: { sql: string }) => getAll(compiled.sql),
  typedExecute: () => {
    throw new Error("the schedule must be written in one batch, not statement by statement");
  },
  expect: () => undefined,
}));

vi.mock("@/components/providers/SystemProvider", async () => {
  const { Kysely, SqliteDialect } = await import("kysely");
  return { db: new Kysely<any>({ dialect: new SqliteDialect({ database: {} as any }) }) };
});

import { syncPaymentInstallments } from "./paymentInstallments";
import { saveScheduleFromBilling } from "./saveScheduleFromBilling";
import { ScheduleBlockedError } from "../utils/scheduleDiff";

type Compiled = { sql: string; parameters: readonly unknown[] };

const EVENT = "event-1";
const USER = "user-1";

const stored = (
  id: string,
  due_date: string | null,
  percentage_bps: number,
  due_on_signing: number,
) => ({ id, due_date, percentage_bps, currency: "USD", due_on_signing });

/** Two stored rows: the marked first one and a second. No payments unless a test adds them. */
function givenStored(payments: unknown[] = []) {
  getAll.mockImplementation((sql: string) =>
    /from "PaymentHistory"/i.test(sql)
      ? Promise.resolve(payments)
      : Promise.resolve([stored("a", "2026-11-26", 5000, 1), stored("b", "2027-02-22", 5000, 0)]),
  );
}

const row = (id: string, dueDate: string, percentageBps: number, dueOnSigning = false) => ({
  id,
  dueDate,
  percentageBps,
  dueOnSigning,
});

function batch(): Compiled[] {
  expect(executeBatch).toHaveBeenCalledTimes(1);
  return executeBatch.mock.calls[0][0] as Compiled[];
}
const kinds = (statements: Compiled[]) =>
  statements.map((s) => `${s.sql.split(" ")[0]} ${s.sql.match(/"(\w+)"/)?.[1]}`.toLowerCase());

beforeEach(() => {
  executeBatch.mockReset();
  getAll.mockReset();
});

describe("syncPaymentInstallments", () => {
  it("writes nothing when nothing changed", async () => {
    givenStored();
    await syncPaymentInstallments(
      EVENT,
      [row("a", "2026-11-26", 5000, true), row("b", "2027-02-22", 5000)],
      "USD",
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("writes the schedule as one batch", async () => {
    givenStored();
    await syncPaymentInstallments(
      EVENT,
      [row("a", "2026-11-26", 5000, true), row("b", "2027-03-01", 5000)],
      "USD",
    );
    expect(kinds(batch())).toEqual(["update paymentinstallments"]);
  });

  it("never writes the date of the marked row without the option", async () => {
    givenStored();
    await syncPaymentInstallments(
      EVENT,
      [row("a", "2026-12-15", 3000, true), row("b", "2027-02-22", 7000)],
      "USD",
    );
    const update = batch()[0];
    expect(update.sql).not.toMatch(/"due_date"/);
  });

  it("writes the first date when the caller may move it, with its Log row in the same batch", async () => {
    givenStored();
    await syncPaymentInstallments(
      EVENT,
      [row("a", "2026-12-15", 5000, true), row("b", "2027-02-22", 5000)],
      "USD",
      { firstDateEditable: true, log: { changedByUserUuid: USER, rows: "first-date" } },
    );
    const statements = batch();
    expect(kinds(statements)).toEqual(["update paymentinstallments", "insert eventchangelog"]);
    expect(statements[0].sql).toMatch(/"due_date"/);
    expect(statements[0].parameters).toContain("2026-12-15");
    expect(statements[1].parameters).toEqual(
      expect.arrayContaining(["first_installment_date", "Nov 26, 2026", "Dec 15, 2026", "update"]),
    );
  });

  it("on the edit page logs only the first date: a changed percentage writes no schedule row", async () => {
    givenStored();
    await syncPaymentInstallments(
      EVENT,
      [row("a", "2026-12-15", 3000, true), row("b", "2027-02-22", 7000)],
      "USD",
      { firstDateEditable: true, log: { changedByUserUuid: USER, rows: "first-date" } },
    );
    const logs = batch().filter((s) => /EventChangeLog/.test(s.sql));
    expect(logs).toHaveLength(1);
    expect(logs[0].parameters).toContain("first_installment_date");
  });

  it("writes no Log row without a log option", async () => {
    givenStored();
    await syncPaymentInstallments(
      EVENT,
      [row("a", "2026-12-15", 5000, true), row("b", "2027-02-22", 5000)],
      "USD",
      { firstDateEditable: true },
    );
    expect(kinds(batch())).toEqual(["update paymentinstallments"]);
  });

  it("refuses a removal that holds money and writes nothing", async () => {
    givenStored([{ installment_id: "b", amount_cents: 100, status: "succeeded" }]);
    await expect(
      syncPaymentInstallments(EVENT, [row("a", "2026-11-26", 10000, true)], "USD"),
    ).rejects.toBeInstanceOf(ScheduleBlockedError);
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("refuses a schedule that does not add up to 100% before reading anything", async () => {
    givenStored();
    await expect(
      syncPaymentInstallments(
        EVENT,
        [row("a", "", 4000, true), row("b", "2027-02-22", 4000)],
        "USD",
      ),
    ).rejects.toThrow();
    expect(executeBatch).not.toHaveBeenCalled();
  });
});

describe("saveScheduleFromBilling", () => {
  it("writes the changes and one Log row per change in one batch", async () => {
    givenStored();
    await saveScheduleFromBilling({
      eventId: EVENT,
      installments: [
        row("a", "2026-12-15", 3000, true),
        row("b", "2027-02-22", 5000),
        row("c", "2027-03-30", 2000),
      ],
      currency: "USD",
      changedByUserUuid: USER,
    });
    const statements = batch();
    expect(kinds(statements)).toEqual([
      "update paymentinstallments",
      "insert paymentinstallments",
      "insert eventchangelog",
      "insert eventchangelog",
      "insert eventchangelog",
    ]);
    const logParams = statements.slice(2).flatMap((s) => [...s.parameters]);
    expect(logParams).toEqual(
      expect.arrayContaining([
        "first_installment_date",
        "payment_schedule",
        "schedule_change",
        "schedule_add",
        "Due Nov 26, 2026 · 50%",
        "Due Dec 15, 2026 · 30%",
        "Due Mar 30, 2027 · 20%",
      ]),
    );
  });

  it("deletes a removed row and logs it, first, in the same batch", async () => {
    givenStored();
    await saveScheduleFromBilling({
      eventId: EVENT,
      installments: [row("a", "2026-11-26", 10000, true)],
      currency: "USD",
      changedByUserUuid: USER,
    });
    const statements = batch();
    expect(kinds(statements)).toEqual([
      "delete paymentinstallments",
      "update paymentinstallments",
      "insert eventchangelog",
      "insert eventchangelog",
    ]);
  });

  it("writes nothing when nothing changed", async () => {
    givenStored();
    await saveScheduleFromBilling({
      eventId: EVENT,
      installments: [row("a", "2026-11-26", 5000, true), row("b", "2027-02-22", 5000)],
      currency: "USD",
      changedByUserUuid: USER,
    });
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("refuses a removal that holds money: the message reaches the caller and nothing is written", async () => {
    givenStored([{ installment_id: "b", amount_cents: 2500, status: "succeeded" }]);
    await expect(
      saveScheduleFromBilling({
        eventId: EVENT,
        installments: [row("a", "2026-11-26", 10000, true)],
        currency: "USD",
        changedByUserUuid: USER,
      }),
    ).rejects.toThrow(/cannot be removed/);
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("an empty first date is never written", async () => {
    givenStored();
    await saveScheduleFromBilling({
      eventId: EVENT,
      installments: [row("a", "", 5000, true), row("b", "2027-02-22", 5000)],
      currency: "USD",
      changedByUserUuid: USER,
    });
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("sets up a schedule for an event that has none: inserts and one 'added' row each", async () => {
    getAll.mockResolvedValue([]);
    await saveScheduleFromBilling({
      eventId: EVENT,
      installments: [row("a", "", 5000, true), row("b", "2027-02-22", 5000)],
      currency: "USD",
      changedByUserUuid: USER,
    });
    expect(kinds(batch())).toEqual([
      "insert paymentinstallments",
      "insert paymentinstallments",
      "insert eventchangelog",
      "insert eventchangelog",
    ]);
  });
});
