import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import {
  DummyDriver,
  Kysely,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
} from "kysely";

const testDb = new Kysely<any>({
  dialect: {
    createAdapter: () => new SqliteAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (db) => new SqliteIntrospector(db),
    createQueryCompiler: () => new SqliteQueryCompiler(),
  },
});

vi.mock("@/components/providers/SystemProvider", () => ({
  get db() {
    return testDb;
  },
}));

import { compileDepositOverdueQueries } from "./usePsDepositOverdue";

const TODAY = "2026-11-15";

let sqlite: DatabaseSync;

function rows(query: { sql: string; parameters: readonly unknown[] }) {
  return sqlite.prepare(query.sql).all(...(query.parameters as any[])) as Record<string, unknown>[];
}

function addEvent(id: string, status = "booked", deleted = 0) {
  sqlite
    .prepare("INSERT INTO Events VALUES (?, ?, ?, '2027-06-01', null, null, null, null)")
    .run(id, status, deleted);
}
function addInstallment(id: string, eventId: string, dueDate: string) {
  sqlite
    .prepare("INSERT INTO PaymentInstallments VALUES (?, ?, ?, 5000)")
    .run(id, eventId, dueDate);
}
function addPayment(id: string, eventId: string) {
  sqlite
    .prepare(
      "INSERT INTO PaymentHistory VALUES (?, ?, null, 100, 'USD', 'succeeded', null, null, null)",
    )
    .run(id, eventId);
}
function addLine(id: string, eventId: string, deleted = 0) {
  sqlite.prepare("INSERT INTO EventLineItems VALUES (?, ?, 2, 500, ?)").run(id, eventId, deleted);
}

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE Events (id TEXT, event_status TEXT, deleted INTEGER, event_start TEXT,
      booked_at TEXT, tax_percent REAL, tax_amount_cents INTEGER, sales_office_uuid TEXT);
    CREATE TABLE PaymentInstallments (id TEXT, event_uuid TEXT, due_date TEXT, percentage_bps INTEGER);
    CREATE TABLE PaymentHistory (id TEXT, event_uuid TEXT, installment_id TEXT, amount_cents INTEGER,
      currency TEXT, status TEXT, paid_at TEXT, created_at TEXT, deleted_at TEXT);
    CREATE TABLE EventLineItems (id TEXT, event_uuid TEXT, quantity INTEGER, value_cents INTEGER, deleted INTEGER);
  `);
});

describe("compileDepositOverdueQueries: which events are read", () => {
  it("reads a booked event with an installment due today or earlier, and only its rows", () => {
    addEvent("e1");
    addInstallment("i1", "e1", TODAY);
    addInstallment("i2", "e1", "2027-05-01");
    addPayment("p1", "e1");
    addLine("l1", "e1");
    addLine("l2", "e1", 1); // a deleted line item

    const q = compileDepositOverdueQueries(TODAY, true);
    expect(rows(q.events).map((r) => r.event_uuid)).toEqual(["e1"]);
    expect(rows(q.installments).map((r) => r.id)).toEqual(["i1", "i2"]);
    expect(rows(q.payments).map((r) => r.id)).toEqual(["p1"]);
    expect(rows(q.lineTotals)).toEqual([{ event_uuid: "e1", line_total_cents: 1000 }]);
  });

  it("skips an event whose installments are all in the future", () => {
    addEvent("e1");
    addInstallment("i1", "e1", "2026-11-16");
    addPayment("p1", "e1");

    const q = compileDepositOverdueQueries(TODAY, true);
    expect(rows(q.events)).toEqual([]);
    expect(rows(q.installments)).toEqual([]);
    expect(rows(q.payments)).toEqual([]);
  });

  it("skips an event that is not booked, or is deleted", () => {
    addEvent("quote", "quoted");
    addEvent("gone", "booked", 1);
    for (const id of ["quote", "gone"]) addInstallment(`i-${id}`, id, "2026-11-01");

    expect(rows(compileDepositOverdueQueries(TODAY, true).events)).toEqual([]);
  });

  it("skips an event with no payment schedule (its balance is a Collections amount, never a deposit)", () => {
    addEvent("e1");
    expect(rows(compileDepositOverdueQueries(TODAY, true).events)).toEqual([]);
  });
});

describe("compileDepositOverdueQueries: who may read money", () => {
  it("reads nothing at all for a role that may not see it", () => {
    addEvent("e1");
    addInstallment("i1", "e1", "2026-11-01");
    addPayment("p1", "e1");
    addLine("l1", "e1");

    const q = compileDepositOverdueQueries(TODAY, false);
    expect(rows(q.events)).toEqual([]);
    expect(rows(q.lineTotals)).toEqual([]);
    expect(rows(q.installments)).toEqual([]);
    expect(rows(q.payments)).toEqual([]);
  });
});
