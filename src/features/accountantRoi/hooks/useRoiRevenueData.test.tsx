import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DatabaseSync } from "node:sqlite";
import {
  DummyDriver,
  Kysely,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
} from "kysely";

// docs/specs/accountant-roi-02-revenue.md §2.3 and §5, and
// docs/specs/accountant-roi-06-events-without-lines.md §2.3 and §5. As the KPI hook is tested: the SQL
// runs on a real SQLite database behind the same bound proxy the app's `db` is, and the hook is
// checked with useTypedQuery mocked (this project has no DOM test environment).
const testDb = new Kysely<any>({
  dialect: {
    createAdapter: () => new SqliteAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (d) => new SqliteIntrospector(d),
    createQueryCompiler: () => new SqliteQueryCompiler(),
  },
});
const boundDb = new Proxy({} as Kysely<any>, {
  get(_target, prop) {
    const value = (testDb as any)[prop];
    return typeof value === "function" ? value.bind(testDb) : value;
  },
});
vi.mock("@/components/providers/SystemProvider", () => ({
  get db() {
    return boundDb;
  },
}));

type QueryResult = { data: unknown[] | undefined; isLoading: boolean; error: Error | undefined };

const state = vi.hoisted(() => ({
  results: {} as Record<string, unknown>,
  currencies: { currencyByOfficeId: new Map<string, string>(), isLoading: false },
}));

vi.mock("@/lib/powersync/typedQuery", () => ({
  expect: () => undefined,
  useTypedQuery: (compiled: { sql: string }) => {
    // The attached-count query reads BleacherEvents like the assigned one does; it is the one that
    // counts, so it has a key of its own.
    const table = compiled.sql.includes("count(")
      ? "Attached"
      : Object.keys(state.results).find((t) => compiled.sql.includes(`from "${t}"`));
    return table ? state.results[table] : { data: undefined, isLoading: true, error: undefined };
  },
}));
vi.mock("@/features/quotesAndBookings/hooks/useOfficeCurrencies", () => ({
  useOfficeCurrencies: () => state.currencies,
}));

const queries = await import("./useRoiRevenueData");
const { useRoiRevenueData } = queries;
const { buildKpiPaymentsQuery } = await import("@/features/accountantKpi/hooks/useKpiData");
const { bleacherEarnings, toEarnings } = await import("../utils/bleacherEarnings");

let sqlite: DatabaseSync;
const run = (compiled: { sql: string; parameters: readonly unknown[] }) =>
  sqlite.prepare(compiled.sql).all(...(compiled.parameters as any[])) as any[];

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    create table "Events" (
      id text primary key, event_status text, deleted integer, sales_office_uuid text,
      tax_percent real, tax_amount_cents integer, contract_revenue_cents integer, event_name text
    );
    create table "EventLineItems" (
      id text primary key, event_uuid text, bleacher_type_uuid text, quantity integer,
      value_cents integer, deleted integer
    );
    create table "BleacherEvents" (
      id text primary key, event_uuid text, bleacher_uuid text
    );
    create table "Bleachers" (
      id text primary key, bleacher_type_uuid text, deleted integer
    );
    create table "PaymentHistory" (
      id text primary key, event_uuid text, installment_id text, amount_cents integer,
      currency text, status text, paid_at text, created_at text, deleted_at text
    );
  `);
});

describe("the events query (R1)", () => {
  it("returns booked and unsigned-changes events that are not deleted, and nothing else", () => {
    sqlite.exec(`
      insert into "Events" values
        ('b1', 'booked', 0, 'o1', 13, 100, 3070000, 'Spring Fair'),
        ('u1', 'unsigned_changes', 0, null, null, null, null, null),
        ('b2', 'booked', 1, null, null, null, null, 'Deleted'),
        ('u2', 'unsigned_changes', 1, null, null, null, null, 'Deleted'),
        ('q1', 'quoted', 0, null, null, null, null, 'Quote'),
        ('l1', 'lost', 0, null, null, null, null, 'Lost'),
        ('d1', 'draft', 0, null, null, null, null, 'Draft'),
        ('n1', null, 0, null, null, null, null, 'No status');
    `);
    const rows = run(queries.buildRoiEventsQuery().compile());
    expect(rows.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual([
      {
        id: "b1",
        event_name: "Spring Fair",
        sales_office_uuid: "o1",
        tax_percent: 13,
        tax_amount_cents: 100,
        contract_revenue_cents: 3070000,
      },
      {
        id: "u1",
        event_name: null,
        sales_office_uuid: null,
        tax_percent: null,
        tax_amount_cents: null,
        contract_revenue_cents: null,
      },
    ]);
    // Spec 07: the name of an event is read for the modal.
    expect(Object.keys(rows[0]).sort()).toEqual(
      [
        "contract_revenue_cents",
        "event_name",
        "id",
        "sales_office_uuid",
        "tax_amount_cents",
        "tax_percent",
      ].sort(),
    );
  });
});

describe("the lines query", () => {
  it("returns one row per line, not a sum, and leaves the deleted lines out", () => {
    sqlite.exec(`
      insert into "EventLineItems" values
        ('l1', 'e1', 't10', 2, 310000, 0),
        ('l2', 'e1', 't10', 1, 280000, 0),
        ('l3', 'e1', null, null, -162500, 0),
        ('l4', 'e1', 't7', 5, 99999, 1),
        ('l5', 'e2', 't7', 1, 220000, 0);
    `);
    const rows = run(queries.buildRoiLinesQuery().compile());
    expect(Object.keys(rows[0]).sort()).toEqual(
      ["bleacher_type_uuid", "event_uuid", "quantity", "value_cents"].sort(),
    );
    expect(rows).toHaveLength(4);
    expect(rows).toContainEqual({
      event_uuid: "e1",
      bleacher_type_uuid: null,
      quantity: null,
      value_cents: -162500,
    });
    expect(rows.some((r) => r.value_cents === 99999)).toBe(false);
  });
});

describe("the assigned bleachers query", () => {
  it("returns the event, the bleacher and its type, and leaves a deleted bleacher out", () => {
    sqlite.exec(`
      insert into "Bleachers" values
        ('B-live', 't10', 0),
        ('B-untyped', null, 0),
        ('B-deleted', 't10', 1);
      insert into "BleacherEvents" values
        ('be1', 'e1', 'B-live'),
        ('be2', 'e1', 'B-untyped'),
        ('be3', 'e1', 'B-deleted'),
        ('be4', 'e2', 'B-missing');
    `);
    const rows = run(queries.buildRoiAssignedQuery().compile());
    expect(rows.toSorted((a, b) => a.bleacher_uuid.localeCompare(b.bleacher_uuid))).toEqual([
      { event_uuid: "e1", bleacher_uuid: "B-live", bleacher_type_uuid: "t10" },
      { event_uuid: "e1", bleacher_uuid: "B-untyped", bleacher_type_uuid: null },
    ]);
  });
});

describe("the attached bleachers query (D29)", () => {
  it("counts the distinct bleachers of each event, deleted ones included", () => {
    sqlite.exec(`
      insert into "Bleachers" values
        ('B-live-1', 't10', 0),
        ('B-live-2', null, 0),
        ('B-deleted', 't10', 1),
        ('B-only-deleted', 't7', 1);
      insert into "BleacherEvents" values
        ('be1', 'e1', 'B-live-1'),
        ('be2', 'e1', 'B-live-2'),
        ('be3', 'e1', 'B-deleted'),
        ('be4', 'e2', 'B-only-deleted'),
        ('be5', 'e3', 'B-live-1');
    `);
    const rows = run(queries.buildRoiAttachedQuery().compile());
    expect(rows.toSorted((a, b) => a.event_uuid.localeCompare(b.event_uuid))).toEqual([
      { event_uuid: "e1", attached_count: 3 },
      { event_uuid: "e2", attached_count: 1 },
      { event_uuid: "e3", attached_count: 1 },
    ]);
  });

  it("does not count a bleacher attached twice to one event twice", () => {
    sqlite.exec(`
      insert into "Bleachers" values ('B1', 't10', 0), ('B2', 't10', 0);
      insert into "BleacherEvents" values
        ('be1', 'e1', 'B1'),
        ('be2', 'e1', 'B1'),
        ('be3', 'e1', 'B2');
    `);
    const rows = run(queries.buildRoiAttachedQuery().compile());
    expect(rows).toEqual([{ event_uuid: "e1", attached_count: 2 }]);
  });

  it("leaves out an attachment whose bleacher does not exist, as the assigned query does", () => {
    sqlite.exec(`
      insert into "Bleachers" values ('B1', 't10', 0);
      insert into "BleacherEvents" values ('be1', 'e1', 'B1'), ('be2', 'e1', 'B-missing');
    `);
    expect(run(queries.buildRoiAttachedQuery().compile())).toEqual([
      { event_uuid: "e1", attached_count: 1 },
    ]);
  });

  it("returns the two columns, and nothing for an event with no bleacher attached", () => {
    sqlite.exec(`
      insert into "Bleachers" values ('B1', 't10', 0);
      insert into "BleacherEvents" values ('be1', 'e1', 'B1');
    `);
    const rows = run(queries.buildRoiAttachedQuery().compile());
    expect(Object.keys(rows[0]).sort()).toEqual(["attached_count", "event_uuid"]);
    expect(rows.some((r) => r.event_uuid === "e-no-bleachers")).toBe(false);
  });
});

describe("the payments query", () => {
  it("is the KPI payments query: the nine columns, deleted payments included", () => {
    sqlite.exec(`
      insert into "PaymentHistory" values
        ('p1', 'e1', null, 100000, 'USD', 'succeeded', '2026-11-04 17:00:00+00', '2026-11-04 17:00:00+00', null),
        ('p2', 'e1', null, 5000, 'USD', 'succeeded', null, '2026-11-05 17:00:00+00', '2026-11-06 00:00:00+00');
    `);
    const rows = run(buildKpiPaymentsQuery().compile());
    expect(rows).toHaveLength(2);
    expect(Object.keys(rows[0]).sort()).toEqual(
      [
        "amount_cents",
        "created_at",
        "currency",
        "deleted_at",
        "event_uuid",
        "id",
        "installment_id",
        "paid_at",
        "status",
      ].sort(),
    );
  });
});

describe("the five queries together", () => {
  it("feed bleacherEarnings: the event of the request, one 15-row bleacher, half paid", () => {
    sqlite.exec(`
      insert into "Events" values ('E1', 'booked', 0, null, 8, null, null, 'Spring Fair');
      insert into "EventLineItems" values
        ('l1', 'E1', 't15', 2, 410000, 0),
        ('l2', 'E1', 't10', 5, 310000, 0),
        ('l3', 'E1', 't7', 4, 220000, 0),
        ('l4', 'E1', null, 1, -162500, 0);
      insert into "Bleachers" values ('B15', 't15', 0);
      insert into "BleacherEvents" values ('be1', 'E1', 'B15');
      insert into "PaymentHistory" values
        ('p1', 'E1', null, 1667250, 'USD', 'succeeded', '2026-03-10 15:00:00+00', '2026-03-10 15:00:00+00', null);
    `);
    const earnings = bleacherEarnings(
      {
        events: run(queries.buildRoiEventsQuery().compile()),
        lines: run(queries.buildRoiLinesQuery().compile()),
        assigned: run(queries.buildRoiAssignedQuery().compile()),
        payments: run(buildKpiPaymentsQuery().compile()),
        attachedCounts: run(queries.buildRoiAttachedQuery().compile()),
      },
      () => "USD",
    );
    expect(earnings).toHaveLength(1);
    expect(earnings[0]).toMatchObject({ bleacherId: "B15", day: "2026-03-10", currency: "USD" });
    expect(earnings[0].cents).toBeCloseTo(194_750, 6);
  });

  it.each(["booked", "unsigned_changes"])(
    "a %s event with no line items shares its contract amount without tax over all its bleachers, the deleted one included",
    (status) => {
      // 3,000,000 with 13% tax in it, three bleachers attached, one of them deleted. Paid in full,
      // the two live ones earn a third of the amount without the tax each.
      sqlite.exec(`
        insert into "Events" values ('E', '${status}', 0, null, 13, null, 3000000, 'No lines');
        insert into "Bleachers" values ('B1', 't10', 0), ('B2', 't7', 0), ('B3', 't10', 1);
        insert into "BleacherEvents" values ('be1', 'E', 'B1'), ('be2', 'E', 'B2'), ('be3', 'E', 'B3');
        insert into "PaymentHistory" values
          ('p1', 'E', null, 3000000, 'USD', 'succeeded', '2026-03-10 15:00:00+00', '2026-03-10 15:00:00+00', null);
      `);
      const earnings = bleacherEarnings(
        {
          events: run(queries.buildRoiEventsQuery().compile()),
          lines: run(queries.buildRoiLinesQuery().compile()),
          assigned: run(queries.buildRoiAssignedQuery().compile()),
          payments: run(buildKpiPaymentsQuery().compile()),
          attachedCounts: run(queries.buildRoiAttachedQuery().compile()),
        },
        () => "USD",
      );
      const tax = Math.round(3_000_000 - 3_000_000 / 1.13);
      const part = (3_000_000 - tax) / 3;
      expect(earnings.map((e) => e.bleacherId).sort()).toEqual(["B1", "B2"]);
      for (const e of earnings) expect(e.cents).toBeCloseTo(part, 6);
    },
  );
});

describe("the hook", () => {
  const ready = (data: unknown[]): QueryResult => ({ data, isLoading: false, error: undefined });
  let seen: ReturnType<typeof useRoiRevenueData> | null = null;
  function Probe() {
    seen = useRoiRevenueData();
    return null;
  }
  const render = () => renderToStaticMarkup(<Probe />);

  beforeEach(() => {
    seen = null;
    state.currencies = { currencyByOfficeId: new Map(), isLoading: false };
    state.results = {
      Events: ready([
        {
          id: "E",
          event_name: "Spring Fair",
          sales_office_uuid: null,
          tax_percent: null,
          tax_amount_cents: null,
          contract_revenue_cents: null,
        },
      ]),
      EventLineItems: ready([
        { event_uuid: "E", bleacher_type_uuid: "T10", quantity: 1, value_cents: 310000 },
      ]),
      BleacherEvents: ready([{ event_uuid: "E", bleacher_uuid: "B10", bleacher_type_uuid: "T10" }]),
      Attached: ready([{ event_uuid: "E", attached_count: 1 }]),
      PaymentHistory: ready([
        {
          id: "P1",
          event_uuid: "E",
          installment_id: null,
          amount_cents: 310000,
          currency: "USD",
          status: "succeeded",
          paid_at: "2026-11-03 17:00:00+00",
          created_at: "2026-11-03 17:00:00+00",
          deleted_at: null,
        },
      ]),
    };
  });

  it("gives the earnings once everything has loaded", () => {
    render();
    expect(seen!.isLoading).toBe(false);
    expect(seen!.error).toBeUndefined();
    expect(seen!.earnings).toEqual([
      { bleacherId: "B10", day: "2026-11-03", currency: "USD", cents: 310000 },
    ]);
  });

  it.each(["Events", "EventLineItems", "BleacherEvents", "Attached", "PaymentHistory"])(
    "has no earnings, and is loading, while the %s query is loading",
    (table) => {
      state.results[table] = { data: undefined, isLoading: true, error: undefined };
      render();
      expect(seen!.isLoading).toBe(true);
      expect(seen!.earnings).toBeUndefined();
    },
  );

  it("is loading while the office currencies load: a Canadian event would be counted in USD", () => {
    state.currencies = { currencyByOfficeId: new Map(), isLoading: true };
    render();
    expect(seen!.isLoading).toBe(true);
    expect(seen!.earnings).toBeUndefined();
  });

  it.each(["BleacherEvents", "Attached"])(
    "reports the error of the %s query and has no earnings, not an empty list",
    (table) => {
      const boom = new Error("boom");
      state.results[table] = { data: undefined, isLoading: false, error: boom };
      render();
      expect(seen!.error).toBe(boom);
      expect(seen!.earnings).toBeUndefined();
    },
  );

  it("gives the earnings of an event with no line items from the contract amount and the attached count", () => {
    state.results.Events = ready([
      {
        id: "E",
        event_name: "No lines",
        sales_office_uuid: null,
        tax_percent: null,
        tax_amount_cents: null,
        contract_revenue_cents: 620000,
      },
    ]);
    state.results.EventLineItems = ready([]);
    // Two bleachers are attached and one of them is deleted: it is in the count, not in the list.
    state.results.Attached = ready([{ event_uuid: "E", attached_count: 2 }]);
    state.results.PaymentHistory = ready([
      {
        id: "P1",
        event_uuid: "E",
        installment_id: null,
        amount_cents: 620000,
        currency: "USD",
        status: "succeeded",
        paid_at: "2026-11-03 17:00:00+00",
        created_at: "2026-11-03 17:00:00+00",
        deleted_at: null,
      },
    ]);
    render();
    expect(seen!.earnings).toEqual([
      { bleacherId: "B10", day: "2026-11-03", currency: "USD", cents: 310000 },
    ]);
  });

  it("gives an empty list, not undefined, when nothing has been earned", () => {
    state.results.PaymentHistory = ready([]);
    render();
    expect(seen!.isLoading).toBe(false);
    expect(seen!.earnings).toEqual([]);
    expect(seen!.earningRows).toEqual([]);
  });

  // docs/specs/accountant-roi-07-breakdown.md §2.2: the hook also returns the rows behind the
  // earnings, and the earnings are made from them once.
  describe("the rows behind the earnings (spec 07)", () => {
    const payment = (id: string, amount: number, paidAt: string) => ({
      id,
      event_uuid: "E",
      installment_id: null,
      amount_cents: amount,
      currency: "USD",
      status: "succeeded",
      paid_at: paidAt,
      created_at: paidAt,
      deleted_at: null,
    });

    it("gives one row for each counted payment, with the event's name and the payment as it is", () => {
      render();
      expect(seen!.earningRows).toEqual([
        {
          bleacherId: "B10",
          eventId: "E",
          eventName: "Spring Fair",
          paymentId: "P1",
          day: "2026-11-03",
          currency: "USD",
          paymentCents: 310000,
          cents: 310000,
        },
      ]);
    });

    it("keeps a payment that earned nothing as a row of 0, and leaves it out of the earnings", () => {
      state.results.PaymentHistory = ready([
        payment("P1", 310000, "2026-11-03 17:00:00+00"),
        payment("P2", 50000, "2026-11-04 17:00:00+00"),
      ]);
      render();
      expect(seen!.earningRows!.map((r) => [r.paymentId, r.cents])).toEqual([
        ["P1", 310000],
        ["P2", 0],
      ]);
      expect(seen!.earnings).toHaveLength(1);
    });

    it("earnings is the rows without the rows of 0", () => {
      state.results.PaymentHistory = ready([
        payment("P1", 310000, "2026-11-03 17:00:00+00"),
        payment("P2", 50000, "2026-11-04 17:00:00+00"),
      ]);
      render();
      expect(seen!.earnings).toEqual(toEarnings(seen!.earningRows!));
    });

    it.each(["Events", "EventLineItems", "BleacherEvents", "Attached", "PaymentHistory"])(
      "has no rows while the %s query is loading",
      (table) => {
        state.results[table] = { data: undefined, isLoading: true, error: undefined };
        render();
        expect(seen!.earningRows).toBeUndefined();
      },
    );

    it("has no rows after an error, and while the office currencies load", () => {
      state.results.Attached = { data: undefined, isLoading: false, error: new Error("boom") };
      render();
      expect(seen!.earningRows).toBeUndefined();
      state.results.Attached = ready([{ event_uuid: "E", attached_count: 1 }]);
      state.currencies = { currencyByOfficeId: new Map(), isLoading: true };
      render();
      expect(seen!.earningRows).toBeUndefined();
    });
  });

  it("takes the currency of an event from its sales office", () => {
    state.currencies = { currencyByOfficeId: new Map([["office-ca", "CAD"]]), isLoading: false };
    state.results.Events = ready([
      {
        id: "E",
        event_name: "Spring Fair",
        sales_office_uuid: "office-ca",
        tax_percent: null,
        tax_amount_cents: null,
        contract_revenue_cents: null,
      },
    ]);
    render();
    // The payment is in USD and the event is in CAD: it does not count.
    expect(seen!.earnings).toEqual([]);

    state.results.PaymentHistory = ready([
      {
        id: "P1",
        event_uuid: "E",
        installment_id: null,
        amount_cents: 310000,
        currency: "CAD",
        status: "succeeded",
        paid_at: "2026-11-03 17:00:00+00",
        created_at: "2026-11-03 17:00:00+00",
        deleted_at: null,
      },
    ]);
    render();
    expect(seen!.earnings).toEqual([
      { bleacherId: "B10", day: "2026-11-03", currency: "CAD", cents: 310000 },
    ]);
  });
});
