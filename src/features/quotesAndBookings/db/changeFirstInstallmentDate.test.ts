import { describe, it, expect, vi, beforeEach } from "vitest";

const { executeBatch } = vi.hoisted(() => ({ executeBatch: vi.fn() }));

vi.mock("@/lib/powersync/typedQuery", () => ({
  typedExecuteBatch: (statements: unknown) => executeBatch(statements),
}));

vi.mock("@/components/providers/SystemProvider", async () => {
  const { Kysely, SqliteDialect } = await import("kysely");
  return { db: new Kysely<any>({ dialect: new SqliteDialect({ database: {} as any }) }) };
});

import { changeFirstInstallmentDate } from "./changeFirstInstallmentDate";

type Compiled = { sql: string; parameters: readonly unknown[] };

const base = {
  eventId: "event-1",
  installmentId: "inst-1",
  from: "2026-11-26" as string | null,
  day: "2026-12-01",
  changedByUserUuid: "user-1",
};

beforeEach(() => executeBatch.mockReset());

describe("changeFirstInstallmentDate", () => {
  it("writes the picked day as it is, with its Log row, in one batch", async () => {
    expect(await changeFirstInstallmentDate(base)).toBe(true);
    expect(executeBatch).toHaveBeenCalledTimes(1);
    const [update, log] = executeBatch.mock.calls[0][0] as Compiled[];
    expect(update.sql).toMatch(/^update "PaymentInstallments" set "due_date" = \?/i);
    expect(update.parameters).toEqual(["2026-12-01", "inst-1", 1]);
    expect(log.sql).toMatch(/^insert into "EventChangeLog"/i);
    expect(log.parameters).toEqual(
      expect.arrayContaining(["first_installment_date", "Nov 26, 2026", "Dec 1, 2026", "update"]),
    );
  });

  it("only touches the marked row", async () => {
    await changeFirstInstallmentDate(base);
    const [update] = executeBatch.mock.calls[0][0] as Compiled[];
    expect(update.sql).toMatch(/"due_on_signing" = \?/);
    expect(update.parameters).toContain(1);
  });

  it("says 'On signing' for a row that had no date", async () => {
    await changeFirstInstallmentDate({ ...base, from: null });
    const [, log] = executeBatch.mock.calls[0][0] as Compiled[];
    expect(log.parameters).toContain("On signing");
  });

  it("writes nothing and logs nothing for the day the row already has", async () => {
    expect(await changeFirstInstallmentDate({ ...base, day: "2026-11-26" })).toBe(false);
    expect(executeBatch).not.toHaveBeenCalled();
  });

  it("refuses something that is not a day", async () => {
    await expect(changeFirstInstallmentDate({ ...base, day: "" })).rejects.toThrow(/date/i);
    await expect(changeFirstInstallmentDate({ ...base, day: "2026-13-45" })).rejects.toThrow(
      /date/i,
    );
    expect(executeBatch).not.toHaveBeenCalled();
  });
});
