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

// docs/specs/accountant-roi-02-revenue.md §2.3 and §5. As the KPI hook is tested: the SQL runs on a
// real SQLite database behind the same bound proxy the app's `db` is, and the hook is checked with
// useTypedQuery mocked (this project has no DOM test environment).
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
    const table = Object.keys(state.results).find((t) => compiled.sql.includes(`from "${t}"`));
    return table ? state.results[table] : { data: undefined, isLoading: true, error: undefined };
  },
}));
vi.mock("@/features/quotesAndBookings/hooks/useOfficeCurrencies", () => ({
  useOfficeCurrencies: () => state.currencies,
}));

const queries = await import("./useRoiRevenueData");
const { useRoiRevenueData } = queries;
const { buildKpiPaymentsQuery } = await import("@/features/accountantKpi/hooks/useKpiData");
const { bleacherEarnings } = await import("../utils/bleacherEarnings");

let sqlite: DatabaseSync;
const run = (compiled: { sql: string; parameters: readonly unknown[] }) =>
  sqlite.prepare(compiled.sql).all(...(compiled.parameters as any[])) as any[];

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    create table "Events" (
      id text primary key, event_status text, deleted integer, sales_office_uuid text,
      tax_percent real, tax_amount_cents integer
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
        ('b1', 'booked', 0, 'o1', 13, 100),
        ('u1', 'unsigned_changes', 0, null, null, null),
        ('b2', 'booked', 1, null, null, null),
        ('u2', 'unsigned_changes', 1, null, null, null),
        ('q1', 'quoted', 0, null, null, null),
        ('l1', 'lost', 0, null, null, null),
        ('d1', 'draft', 0, null, null, null),
        ('n1', null, 0, null, null, null);
    `);
    const rows = run(queries.buildRoiEventsQuery().compile());
    expect(rows.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual([
      { id: "b1", sales_office_uuid: "o1", tax_percent: 13, tax_amount_cents: 100 },
      {
        id: "u1",
        sales_office_uuid: null,
        tax_percent: null,
        tax_amount_cents: null,
      },
    ]);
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

describe("the four queries together", () => {
  it("feed bleacherEarnings: the event of the request, one 15-row bleacher, half paid", () => {
    sqlite.exec(`
      insert into "Events" values ('E1', 'booked', 0, null, 8, null);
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
      },
      () => "USD",
    );
    expect(earnings).toHaveLength(1);
    expect(earnings[0]).toMatchObject({ bleacherId: "B15", day: "2026-03-10", currency: "USD" });
    expect(earnings[0].cents).toBeCloseTo(194_750, 6);
  });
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
        { id: "E", sales_office_uuid: null, tax_percent: null, tax_amount_cents: null },
      ]),
      EventLineItems: ready([
        { event_uuid: "E", bleacher_type_uuid: "T10", quantity: 1, value_cents: 310000 },
      ]),
      BleacherEvents: ready([{ event_uuid: "E", bleacher_uuid: "B10", bleacher_type_uuid: "T10" }]),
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

  it.each(["Events", "EventLineItems", "BleacherEvents", "PaymentHistory"])(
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

  it("reports the error and has no earnings, not an empty list", () => {
    const boom = new Error("boom");
    state.results.BleacherEvents = { data: undefined, isLoading: false, error: boom };
    render();
    expect(seen!.error).toBe(boom);
    expect(seen!.earnings).toBeUndefined();
  });

  it("gives an empty list, not undefined, when nothing has been earned", () => {
    state.results.PaymentHistory = ready([]);
    render();
    expect(seen!.isLoading).toBe(false);
    expect(seen!.earnings).toEqual([]);
  });

  it("takes the currency of an event from its sales office", () => {
    state.currencies = { currencyByOfficeId: new Map([["office-ca", "CAD"]]), isLoading: false };
    state.results.Events = ready([
      { id: "E", sales_office_uuid: "office-ca", tax_percent: null, tax_amount_cents: null },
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
