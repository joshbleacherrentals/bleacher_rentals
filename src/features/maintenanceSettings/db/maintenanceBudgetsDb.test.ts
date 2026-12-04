import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  Kysely,
  DummyDriver,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
  type CompiledQuery,
} from "kysely";

// A real Kysely instance that compiles to SQLite SQL but never connects.
const testDb = new Kysely<any>({
  dialect: {
    createAdapter: () => new SqliteAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (d) => new SqliteIntrospector(d),
    createQueryCompiler: () => new SqliteQueryCompiler(),
  },
});

const executed: CompiledQuery[] = [];

vi.mock("@/components/providers/SystemProvider", () => ({
  get db() {
    return testDb;
  },
}));

vi.mock("@/lib/powersync/typedQuery", () => ({
  expect: () => undefined,
  typedExecute: (compiled: CompiledQuery) => {
    executed.push(compiled);
    return Promise.resolve();
  },
}));

import { buildBudgetsQuery, createBudget, updateBudget } from "./maintenanceBudgetsDb";
import { saveBudget } from "./saveBudget";

beforeEach(() => {
  executed.length = 0;
});

describe("buildBudgetsQuery", () => {
  it("reads every budget, with no filter", () => {
    const { sql, parameters } = buildBudgetsQuery();
    expect(sql).toBe(
      'select "id" as "id", "year" as "year", "currency" as "currency", "amount_cents" as "amount_cents" from "MaintenanceBudgets"',
    );
    expect(parameters).toEqual([]);
  });
});

describe("createBudget", () => {
  it("inserts one row with a new id", async () => {
    const id = await createBudget({ year: 2026, currency: "USD", amountCents: 1000050 });
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(executed).toHaveLength(1);
    expect(executed[0].sql).toBe(
      'insert into "MaintenanceBudgets" ("id", "year", "currency", "amount_cents", "created_at") values (?, ?, ?, ?, ?)',
    );
    const [paramId, year, currency, cents, createdAt] = executed[0].parameters;
    expect([paramId, year, currency, cents]).toEqual([id, 2026, "USD", 1000050]);
    expect(Number.isNaN(Date.parse(String(createdAt)))).toBe(false);
  });
});

describe("updateBudget", () => {
  it("rewrites the year, the currency and the amount of that row, and nothing else", async () => {
    await updateBudget("abc", { year: 2027, currency: "CAD", amountCents: 500 });
    expect(executed).toHaveLength(1);
    expect(executed[0].sql).toBe(
      'update "MaintenanceBudgets" set "year" = ?, "currency" = ?, "amount_cents" = ? where "id" = ?',
    );
    expect(executed[0].parameters).toEqual([2027, "CAD", 500, "abc"]);
  });
});

describe("saveBudget", () => {
  const budgets = [
    { id: "1", year: 2026, currency: "USD", amount_cents: 1000000 },
    { id: "2", year: 2026, currency: "CAD", amount_cents: 500000 },
  ];

  it("adds a budget for a year and currency that has none", async () => {
    const result = await saveBudget({
      values: { year: "2025", currency: "USD", amount: "10,000.50" },
      editingId: null,
      budgets,
    });
    expect(result).toEqual({ ok: true });
    expect(executed).toHaveLength(1);
    expect(executed[0].sql).toContain('insert into "MaintenanceBudgets"');
    expect(executed[0].parameters.slice(1, 4)).toEqual([2025, "USD", 1000050]);
  });

  it("changes the budget being edited, to any year, currency or amount that is free", async () => {
    const result = await saveBudget({
      values: { year: "2030", currency: "CAD", amount: "1" },
      editingId: "1",
      budgets,
    });
    expect(result).toEqual({ ok: true });
    expect(executed).toHaveLength(1);
    expect(executed[0].sql).toContain('update "MaintenanceBudgets" set');
    expect(executed[0].parameters).toEqual([2030, "CAD", 100, "1"]);
  });

  it("lets a budget change only its amount, keeping its own year and currency", async () => {
    const result = await saveBudget({
      values: { year: "2026", currency: "USD", amount: "12000" },
      editingId: "1",
      budgets,
    });
    expect(result).toEqual({ ok: true });
    expect(executed[0].parameters).toEqual([2026, "USD", 1200000, "1"]);
  });

  it("writes nothing and names the field when something is wrong", async () => {
    const duplicate = await saveBudget({
      values: { year: "2026", currency: "USD", amount: "5" },
      editingId: null,
      budgets,
    });
    const editedIntoDuplicate = await saveBudget({
      values: { year: "2026", currency: "CAD", amount: "5" },
      editingId: "1",
      budgets,
    });
    const badAmount = await saveBudget({
      values: { year: "2027", currency: "USD", amount: "0" },
      editingId: null,
      budgets,
    });
    expect(duplicate).toEqual({
      ok: false,
      field: "year",
      message: "A USD budget for 2026 already exists. Edit it instead.",
    });
    expect(editedIntoDuplicate).toMatchObject({ ok: false, field: "year" });
    expect(badAmount).toMatchObject({ ok: false, field: "amount" });
    expect(executed).toHaveLength(0);
  });

  it("never deletes: it only inserts and updates", async () => {
    await saveBudget({
      values: { year: "2025", currency: "USD", amount: "1" },
      editingId: null,
      budgets,
    });
    await saveBudget({
      values: { year: "2026", currency: "USD", amount: "2" },
      editingId: "1",
      budgets,
    });
    expect(executed.every((q) => /^(insert|update) /.test(q.sql))).toBe(true);
  });
});
