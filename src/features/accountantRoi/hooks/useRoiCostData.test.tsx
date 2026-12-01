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

// docs/specs/accountant-roi-03-costs.md §2.4 and §5. As the revenue hook is tested: the six SQL
// queries run on a real SQLite database behind the same bound proxy the app's `db` is, and the hook
// is checked with useTypedQuery mocked (this project has no DOM test environment).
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

const state = vi.hoisted(() => ({ results: {} as Record<string, unknown> }));

vi.mock("@/lib/powersync/typedQuery", () => ({
  expect: () => undefined,
  useTypedQuery: (compiled: { sql: string }) => {
    const table = Object.keys(state.results).find((t) => compiled.sql.includes(`from "${t}"`));
    return table ? state.results[table] : { data: undefined, isLoading: true, error: undefined };
  },
}));

const queries = await import("./useRoiCostData");
const { useRoiCostData } = queries;
const { trackerCosts } = await import("../utils/trackerCosts");
const { repairCosts } = await import("../utils/repairCosts");

let sqlite: DatabaseSync;
const run = (compiled: { sql: string; parameters: readonly unknown[] }) =>
  sqlite.prepare(compiled.sql).all(...(compiled.parameters as any[])) as any[];

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    create table "WorkTrackers" (
      id text primary key, status text, date text, pay_cents integer, bleacher_uuid text,
      actual_bleacher_uuid text, driver_uuid text, distance_meters integer, drive_minutes integer
    );
    create table "Drivers" (
      id text primary key, pay_rate_cents integer, pay_currency text, pay_per_unit text,
      is_active integer
    );
    create table "DriverPayRanges" (
      id text primary key, created_at text, driver_uuid text, min_value integer, max_value integer,
      rate real
    );
    create table "MaintenanceEvents" (
      id text primary key, event_start text, currency text, deleted integer, status text
    );
    create table "MaintenanceLineItems" (
      id text primary key, maintenance_event_uuid text, bleacher_uuid text, labor_cents integer,
      parts_cents integer, tax_cents integer, freight_cents integer, deleted integer
    );
    create table "Bleachers" (
      id text primary key, bleacher_number integer, linxup_device_id text, created_at text,
      deleted integer
    );
  `);
});

describe("the work trackers query (R8)", () => {
  it("returns completed trackers only, with the eight columns and no status", () => {
    sqlite.exec(`
      insert into "WorkTrackers" values
        ('T1', 'completed', '2026-11-10', 30000, 'B1', 'B2', 'D1', 160000, 120),
        ('T2', 'in_progress', '2026-11-10', 100, 'B1', null, 'D1', null, null),
        ('T3', 'declined', '2026-11-10', 100, 'B1', null, 'D1', null, null),
        ('T4', 'released', '2026-11-10', 100, 'B1', null, 'D1', null, null),
        ('T5', null, '2026-11-10', 100, 'B1', null, 'D1', null, null),
        ('T6', 'completed', null, null, null, null, null, null, null);
    `);
    const rows = run(queries.buildRoiTrackersQuery().compile());
    expect(rows.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual([
      {
        id: "T1",
        date: "2026-11-10",
        pay_cents: 30000,
        bleacher_uuid: "B1",
        actual_bleacher_uuid: "B2",
        driver_uuid: "D1",
        distance_meters: 160000,
        drive_minutes: 120,
      },
      {
        id: "T6",
        date: null,
        pay_cents: null,
        bleacher_uuid: null,
        actual_bleacher_uuid: null,
        driver_uuid: null,
        distance_meters: null,
        drive_minutes: null,
      },
    ]);
    expect(Object.keys(rows[0]).sort()).toEqual(
      [
        "actual_bleacher_uuid",
        "bleacher_uuid",
        "date",
        "distance_meters",
        "driver_uuid",
        "drive_minutes",
        "id",
        "pay_cents",
      ].sort(),
    );
  });
});

describe("the drivers query", () => {
  it("returns every driver, the inactive ones too, with four columns", () => {
    sqlite.exec(`
      insert into "Drivers" values
        ('D1', 530, 'USD', 'KM', 1),
        ('D2', 400, 'CAD', 'MI', 0),
        ('D3', null, null, null, null);
    `);
    const rows = run(queries.buildRoiDriversQuery().compile());
    expect(rows.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual([
      { id: "D1", pay_rate_cents: 530, pay_currency: "USD", pay_per_unit: "KM" },
      { id: "D2", pay_rate_cents: 400, pay_currency: "CAD", pay_per_unit: "MI" },
      { id: "D3", pay_rate_cents: null, pay_currency: null, pay_per_unit: null },
    ]);
  });
});

describe("the pay bands query", () => {
  it("returns every band with five columns", () => {
    sqlite.exec(`
      insert into "DriverPayRanges" values
        ('R1', '2026-08-14 12:00:00+00', 'D1', 100, null, 3.5),
        ('R2', '2026-08-14 12:00:00+00', 'D1', 0, 100, 5);
    `);
    const rows = run(queries.buildRoiPayRangesQuery().compile());
    expect(rows.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual([
      { id: "R1", driver_uuid: "D1", min_value: 100, max_value: null, rate: 3.5 },
      { id: "R2", driver_uuid: "D1", min_value: 0, max_value: 100, rate: 5 },
    ]);
  });
});

describe("the repairs query (D11)", () => {
  it("returns repairs that are not deleted, whatever their status, with three columns", () => {
    sqlite.exec(`
      insert into "MaintenanceEvents" values
        ('R1', '2026-11-03', 'USD', 0, 'completed'),
        ('R2', '2026-11-04', 'CAD', 0, 'reported'),
        ('R3', '2026-11-05', 'USD', 0, 'in_progress'),
        ('R4', '2026-11-06', 'USD', 1, 'completed');
    `);
    const rows = run(queries.buildRoiRepairsQuery().compile());
    expect(rows.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual([
      { id: "R1", event_start: "2026-11-03", currency: "USD" },
      { id: "R2", event_start: "2026-11-04", currency: "CAD" },
      { id: "R3", event_start: "2026-11-05", currency: "USD" },
    ]);
  });
});

describe("the repair services query (D11)", () => {
  it("returns one row per service that is not deleted, with six columns", () => {
    sqlite.exec(`
      insert into "MaintenanceLineItems" values
        ('L1', 'R1', 'B1', 10000, 8000, 1300, 700, 0),
        ('L2', 'R1', 'B2', 100, 0, 0, 0, 0),
        ('L3', 'R1', 'B3', 99999, 0, 0, 0, 1),
        ('L4', 'R2', null, null, null, null, null, 0);
    `);
    const rows = run(queries.buildRoiRepairLinesQuery().compile());
    expect(rows).toHaveLength(3);
    expect(rows).toContainEqual({
      maintenance_event_uuid: "R1",
      bleacher_uuid: "B1",
      labor_cents: 10000,
      parts_cents: 8000,
      tax_cents: 1300,
      freight_cents: 700,
    });
    expect(rows.some((r) => r.labor_cents === 99999)).toBe(false);
    expect(Object.keys(rows[0]).sort()).toEqual(
      [
        "bleacher_uuid",
        "freight_cents",
        "labor_cents",
        "maintenance_event_uuid",
        "parts_cents",
        "tax_cents",
      ].sort(),
    );
  });
});

describe("the bleachers query (D13)", () => {
  it("returns every live bleacher, even with no GPS, and leaves a deleted one out", () => {
    sqlite.exec(`
      insert into "Bleachers" values
        ('B1', 1, 'LX-1', '2026-10-30 15:00:00+00', 0),
        ('B2', 2, null, '2026-10-30 15:00:00+00', 0),
        ('B3', null, '', null, 0),
        ('B4', 4, 'LX-4', '2026-10-30 15:00:00+00', 1);
    `);
    const rows = run(queries.buildRoiBleachersQuery().compile());
    expect(rows.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual([
      {
        id: "B1",
        bleacher_number: 1,
        linxup_device_id: "LX-1",
        created_at: "2026-10-30 15:00:00+00",
      },
      {
        id: "B2",
        bleacher_number: 2,
        linxup_device_id: null,
        created_at: "2026-10-30 15:00:00+00",
      },
      { id: "B3", bleacher_number: null, linxup_device_id: "", created_at: null },
    ]);
  });
});

describe("the queries together", () => {
  it("feed the cost functions: a trip with no amount, a band, and a repair", () => {
    sqlite.exec(`
      insert into "Drivers" values ('D1', 530, 'USD', 'KM', 1);
      insert into "DriverPayRanges" values ('R1', '2026-08-14 12:00:00+00', 'D1', 100, null, 3.5);
      insert into "WorkTrackers" values
        ('T1', 'completed', '2026-11-10', null, 'B1', null, 'D1', 160000, 120),
        ('T2', 'completed', '2026-11-11', 30000, 'B1', 'B2', 'D1', null, null);
      insert into "MaintenanceEvents" values ('M1', '2026-11-03', 'USD', 0, 'completed');
      insert into "MaintenanceLineItems" values ('L1', 'M1', 'B1', 10000, 8000, 1300, 700, 0);
    `);
    const trackers = trackerCosts(
      run(queries.buildRoiTrackersQuery().compile()),
      run(queries.buildRoiDriversQuery().compile()),
      run(queries.buildRoiPayRangesQuery().compile()),
    );
    const repairs = repairCosts(
      run(queries.buildRoiRepairsQuery().compile()),
      run(queries.buildRoiRepairLinesQuery().compile()),
    );
    const all = [...trackers, ...repairs].toSorted(
      (a, b) => a.bleacherId.localeCompare(b.bleacherId) || a.day.localeCompare(b.day),
    );
    expect(all).toEqual([
      { bleacherId: "B1", day: "2026-11-03", currency: "USD", cents: 20_000 },
      { bleacherId: "B1", day: "2026-11-10", currency: "USD", cents: expect.closeTo(56_000, 6) },
      { bleacherId: "B2", day: "2026-11-11", currency: "USD", cents: 30_000 },
    ]);
  });
});

describe("the hook", () => {
  const ready = (data: unknown[]): QueryResult => ({ data, isLoading: false, error: undefined });
  const TABLES = [
    "WorkTrackers",
    "Drivers",
    "DriverPayRanges",
    "MaintenanceEvents",
    "MaintenanceLineItems",
    "Bleachers",
  ] as const;
  let seen: ReturnType<typeof useRoiCostData> | null = null;
  function Probe() {
    seen = useRoiCostData();
    return null;
  }
  const render = () => renderToStaticMarkup(<Probe />);

  beforeEach(() => {
    seen = null;
    state.results = {
      WorkTrackers: ready([
        {
          id: "T1",
          date: "2026-11-10",
          pay_cents: 30_000,
          bleacher_uuid: "B1",
          actual_bleacher_uuid: null,
          driver_uuid: "D1",
          distance_meters: null,
          drive_minutes: null,
        },
      ]),
      Drivers: ready([{ id: "D1", pay_rate_cents: 530, pay_currency: "USD", pay_per_unit: "KM" }]),
      DriverPayRanges: ready([]),
      MaintenanceEvents: ready([{ id: "M1", event_start: "2026-11-03", currency: "CAD" }]),
      MaintenanceLineItems: ready([
        {
          maintenance_event_uuid: "M1",
          bleacher_uuid: "B1",
          labor_cents: 10_000,
          parts_cents: 8_000,
          tax_cents: 1_300,
          freight_cents: 700,
        },
      ]),
      Bleachers: ready([
        { id: "B1", bleacher_number: 1, linxup_device_id: "LX-1", created_at: null },
      ]),
    };
  });

  it("gives the work tracker and repair costs, and the bleachers, once everything has loaded", () => {
    render();
    expect(seen!.isLoading).toBe(false);
    expect(seen!.error).toBeUndefined();
    expect(seen!.costs).toHaveLength(2);
    expect(seen!.costs).toEqual(
      expect.arrayContaining([
        { bleacherId: "B1", day: "2026-11-10", currency: "USD", cents: 30_000 },
        { bleacherId: "B1", day: "2026-11-03", currency: "CAD", cents: 20_000 },
      ]),
    );
    expect(seen!.bleachers).toEqual([
      { id: "B1", bleacher_number: 1, linxup_device_id: "LX-1", created_at: null },
    ]);
  });

  it("works out the amount of a tracker that has none, with the bands it was given", () => {
    state.results.WorkTrackers = ready([
      {
        id: "T1",
        date: "2026-11-10",
        pay_cents: null,
        bleacher_uuid: "B1",
        actual_bleacher_uuid: null,
        driver_uuid: "D1",
        distance_meters: 160_000,
        drive_minutes: 120,
      },
    ]);
    state.results.DriverPayRanges = ready([
      { id: "R1", driver_uuid: "D1", min_value: 100, max_value: null, rate: 3.5 },
    ]);
    render();
    const tracker = seen!.costs!.find((c) => c.day === "2026-11-10")!;
    expect(tracker.cents).toBeCloseTo(56_000, 6);
  });

  it.each(TABLES)("is loading, with no costs, while the %s query is loading", (table) => {
    state.results[table] = { data: undefined, isLoading: true, error: undefined };
    render();
    expect(seen!.isLoading).toBe(true);
    expect(seen!.costs).toBeUndefined();
  });

  it("has no bleachers while the bleachers query is loading", () => {
    state.results.Bleachers = { data: undefined, isLoading: true, error: undefined };
    render();
    expect(seen!.isLoading).toBe(true);
    expect(seen!.bleachers).toBeUndefined();
  });

  it.each(TABLES)("reports the error, and gives no costs, when the %s query fails", (table) => {
    const boom = new Error(`boom ${table}`);
    state.results[table] = { data: undefined, isLoading: false, error: boom };
    render();
    expect(seen!.error).toBe(boom);
    expect(seen!.costs).toBeUndefined();
  });

  it("gives an empty list, not undefined, when there is nothing to cost", () => {
    state.results.WorkTrackers = ready([]);
    state.results.MaintenanceEvents = ready([]);
    state.results.MaintenanceLineItems = ready([]);
    render();
    expect(seen!.isLoading).toBe(false);
    expect(seen!.costs).toEqual([]);
  });

  it("gives an empty list of bleachers, not undefined, when there are none", () => {
    state.results.Bleachers = ready([]);
    render();
    expect(seen!.bleachers).toEqual([]);
  });
});
