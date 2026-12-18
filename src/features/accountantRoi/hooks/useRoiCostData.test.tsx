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
    // The driver-names query reads Drivers like the pay one does; it is the one that joins Users, so it
    // has a key of its own.
    const table = compiled.sql.includes('"Users"')
      ? "DriverNames"
      : Object.keys(state.results).find((t) => compiled.sql.includes(`from "${t}"`));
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
      actual_bleacher_uuid text, driver_uuid text, distance_meters integer, drive_minutes integer,
      work_tracker_type_uuid text
    );
    create table "WorkTrackerTypes" (id text primary key, code text, is_deleted integer);
    create table "Drivers" (
      id text primary key, pay_rate_cents integer, pay_currency text, pay_per_unit text,
      is_active integer, user_uuid text
    );
    create table "Users" (id text primary key, first_name text, last_name text);
    create table "Vendors" (id text primary key, display_name text, is_active integer);
    create table "DriverPayRanges" (
      id text primary key, created_at text, driver_uuid text, min_value integer, max_value integer,
      rate real
    );
    create table "MaintenanceEvents" (
      id text primary key, event_start text, currency text, deleted integer, status text,
      event_name text, vendor_uuid text
    );
    create table "MaintenanceLineItems" (
      id text primary key, maintenance_event_uuid text, bleacher_uuid text, labor_cents integer,
      parts_cents integer, tax_cents integer, freight_cents integer, credit_card_fee_cents integer, deleted integer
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
      insert into "WorkTrackers" (id, status, date, pay_cents, bleacher_uuid, actual_bleacher_uuid, driver_uuid, distance_meters, drive_minutes) values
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

describe("the work trackers query, the type of the tracker (docs/specs/repair-work-tracker.md §4.1)", () => {
  const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort();

  beforeEach(() => {
    sqlite.exec(`
      insert into "WorkTrackerTypes" values
        ('TY-trip', 'trip', 0),
        ('TY-repair', 'repair_maintenance', 0),
        ('TY-site', 'site_visit_cleaning_other', 0),
        ('TY-legacy', null, 1);
    `);
  });

  it("leaves out a completed tracker of the type Repair / Maintenance", () => {
    sqlite.exec(`
      insert into "WorkTrackers" (id, status, date, pay_cents, work_tracker_type_uuid) values
        ('R1', 'completed', '2026-11-10', 30000, 'TY-repair'),
        ('T1', 'completed', '2026-11-10', 30000, 'TY-trip');
    `);
    expect(ids(run(queries.buildRoiTrackersQuery().compile()))).toEqual(["T1"]);
  });

  it("still counts a Site Visit, a tracker with no type, one whose type row is missing, and one on a soft-deleted legacy type", () => {
    sqlite.exec(`
      insert into "WorkTrackers" (id, status, date, pay_cents, work_tracker_type_uuid) values
        ('S1', 'completed', '2026-11-10', 100, 'TY-site'),
        ('N1', 'completed', '2026-11-10', 100, null),
        ('M1', 'completed', '2026-11-10', 100, 'TY-gone'),
        ('L1', 'completed', '2026-11-10', 100, 'TY-legacy');
    `);
    expect(ids(run(queries.buildRoiTrackersQuery().compile()))).toEqual(["L1", "M1", "N1", "S1"]);
  });

  it("still returns each tracker once, with the same eight columns", () => {
    sqlite.exec(`
      insert into "WorkTrackers" (id, status, date, pay_cents, work_tracker_type_uuid) values
        ('T1', 'completed', '2026-11-10', 100, 'TY-trip');
    `);
    const rows = run(queries.buildRoiTrackersQuery().compile());
    expect(rows).toHaveLength(1);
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
        ('D1', 530, 'USD', 'KM', 1, 'U1'),
        ('D2', 400, 'CAD', 'MI', 0, 'U2'),
        ('D3', null, null, null, null, null);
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
  it("returns repairs that are not deleted, whatever their status, with five columns (spec 07: the name and the vendor too)", () => {
    sqlite.exec(`
      insert into "MaintenanceEvents" values
        ('R1', '2026-11-03', 'USD', 0, 'completed', 'Brake repair', 'V1'),
        ('R2', '2026-11-04', 'CAD', 0, 'reported', null, null),
        ('R3', '2026-11-05', 'USD', 0, 'in_progress', 'Welding', 'V2'),
        ('R4', '2026-11-06', 'USD', 1, 'completed', 'Deleted', 'V1');
    `);
    const rows = run(queries.buildRoiRepairsQuery().compile());
    expect(rows.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual([
      {
        id: "R1",
        event_start: "2026-11-03",
        currency: "USD",
        event_name: "Brake repair",
        vendor_uuid: "V1",
      },
      { id: "R2", event_start: "2026-11-04", currency: "CAD", event_name: null, vendor_uuid: null },
      {
        id: "R3",
        event_start: "2026-11-05",
        currency: "USD",
        event_name: "Welding",
        vendor_uuid: "V2",
      },
    ]);
    expect(Object.keys(rows[0]).sort()).toEqual(
      ["currency", "event_name", "event_start", "id", "vendor_uuid"].sort(),
    );
  });
});

describe("the repair services query (D11)", () => {
  it("returns one row per service that is not deleted, with seven columns", () => {
    sqlite.exec(`
      insert into "MaintenanceLineItems" values
        ('L1', 'R1', 'B1', 10000, 8000, 1300, 700, 580, 0),
        ('L2', 'R1', 'B2', 100, 0, 0, 0, 0, 0),
        ('L3', 'R1', 'B3', 99999, 0, 0, 0, 0, 1),
        ('L4', 'R2', null, null, null, null, null, null, 0);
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
      credit_card_fee_cents: 580,
    });
    expect(rows.some((r) => r.labor_cents === 99999)).toBe(false);
    expect(Object.keys(rows[0]).sort()).toEqual(
      [
        "bleacher_uuid",
        "credit_card_fee_cents",
        "freight_cents",
        "labor_cents",
        "maintenance_event_uuid",
        "parts_cents",
        "tax_cents",
      ].sort(),
    );
  });
});

// docs/specs/accountant-roi-07-breakdown.md §2.3: the names of drivers and vendors, for the modal.
describe("the driver names query (spec 07)", () => {
  it("joins Drivers to Users: a driver with a Users row has its name, one with none has no row", () => {
    sqlite.exec(`
      insert into "Users" values ('U1', 'Ada', 'Lovelace'), ('U2', 'Grace', null), ('U3', null, null);
      insert into "Drivers" values
        ('D1', 530, 'USD', 'KM', 1, 'U1'),
        ('D2', 400, 'CAD', 'MI', 0, 'U2'),
        ('D3', 400, 'CAD', 'MI', 1, 'U3'),
        ('D4', 400, 'CAD', 'MI', 1, 'U-missing'),
        ('D5', 400, 'CAD', 'MI', 1, null);
    `);
    const rows = run(queries.buildRoiDriverNamesQuery().compile());
    expect(rows.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual([
      { id: "D1", first_name: "Ada", last_name: "Lovelace" },
      { id: "D2", first_name: "Grace", last_name: null },
      { id: "D3", first_name: null, last_name: null },
    ]);
    expect(Object.keys(rows[0]).sort()).toEqual(["first_name", "id", "last_name"]);
  });

  it("returns the id of the driver, not of the user, and includes the inactive drivers", () => {
    sqlite.exec(`
      insert into "Users" values ('U1', 'Ada', 'Lovelace');
      insert into "Drivers" values ('D-inactive', 530, 'USD', 'KM', 0, 'U1');
    `);
    expect(run(queries.buildRoiDriverNamesQuery().compile())).toEqual([
      { id: "D-inactive", first_name: "Ada", last_name: "Lovelace" },
    ]);
  });
});

describe("the vendors query (spec 07)", () => {
  it("returns every vendor with its id and name, a deleted or inactive one too", () => {
    sqlite.exec(`
      insert into "Vendors" values ('V1', 'Acme Welding', 1), ('V2', null, 0), ('V3', 'Old Co', 0);
    `);
    const rows = run(queries.buildRoiVendorsQuery().compile());
    expect(rows.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual([
      { id: "V1", display_name: "Acme Welding" },
      { id: "V2", display_name: null },
      { id: "V3", display_name: "Old Co" },
    ]);
    expect(Object.keys(rows[0]).sort()).toEqual(["display_name", "id"]);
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
      insert into "Drivers" values ('D1', 530, 'USD', 'KM', 1, 'U1');
      insert into "DriverPayRanges" values ('R1', '2026-08-14 12:00:00+00', 'D1', 100, null, 3.5);
      insert into "WorkTrackers" (id, status, date, pay_cents, bleacher_uuid, actual_bleacher_uuid, driver_uuid, distance_meters, drive_minutes) values
        ('T1', 'completed', '2026-11-10', null, 'B1', null, 'D1', 160000, 120),
        ('T2', 'completed', '2026-11-11', 30000, 'B1', 'B2', 'D1', null, null);
      insert into "MaintenanceEvents" values ('M1', '2026-11-03', 'USD', 0, 'completed', 'Brake repair', null);
      insert into "MaintenanceLineItems" values ('L1', 'M1', 'B1', 10000, 8000, 1300, 700, 0, 0);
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
      {
        bleacherId: "B1",
        day: "2026-11-03",
        currency: "USD",
        cents: 20_000,
        kind: "repair",
        sourceId: "M1",
      },
      {
        bleacherId: "B1",
        day: "2026-11-10",
        currency: "USD",
        cents: expect.closeTo(56_000, 6),
        kind: "tracker",
        sourceId: "T1",
      },
      {
        bleacherId: "B2",
        day: "2026-11-11",
        currency: "USD",
        cents: 30_000,
        kind: "tracker",
        sourceId: "T2",
      },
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
    "DriverNames",
    "Vendors",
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
      MaintenanceEvents: ready([
        {
          id: "M1",
          event_start: "2026-11-03",
          currency: "CAD",
          event_name: "Brake repair",
          vendor_uuid: "V1",
        },
      ]),
      MaintenanceLineItems: ready([
        {
          maintenance_event_uuid: "M1",
          bleacher_uuid: "B1",
          labor_cents: 10_000,
          parts_cents: 8_000,
          tax_cents: 1_300,
          freight_cents: 700,
          credit_card_fee_cents: 0,
        },
      ]),
      Bleachers: ready([
        { id: "B1", bleacher_number: 1, linxup_device_id: "LX-1", created_at: null },
      ]),
      DriverNames: ready([{ id: "D1", first_name: "Ada", last_name: "Lovelace" }]),
      Vendors: ready([{ id: "V1", display_name: "Acme Welding" }]),
    };
  });

  it("gives the work tracker and repair costs, and the bleachers, once everything has loaded", () => {
    render();
    expect(seen!.isLoading).toBe(false);
    expect(seen!.error).toBeUndefined();
    expect(seen!.costs).toHaveLength(2);
    expect(seen!.costs).toEqual(
      expect.arrayContaining([
        {
          bleacherId: "B1",
          day: "2026-11-10",
          currency: "USD",
          cents: 30_000,
          kind: "tracker",
          sourceId: "T1",
        },
        {
          bleacherId: "B1",
          day: "2026-11-03",
          currency: "CAD",
          cents: 20_000,
          kind: "repair",
          sourceId: "M1",
        },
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

  describe("the labels (spec 07)", () => {
    it("names a tracker by its driver, and a repair by its name and its vendor", () => {
      render();
      expect(seen!.labels).toBeInstanceOf(Map);
      expect(seen!.labels!.get("T1")).toBe("Ada Lovelace");
      expect(seen!.labels!.get("M1")).toBe("Brake repair · Acme Welding");
    });

    it("a driver with no name row is Unknown driver, and a repair with no vendor is its name", () => {
      state.results.DriverNames = ready([]);
      state.results.Vendors = ready([]);
      render();
      expect(seen!.labels!.get("T1")).toBe("Unknown driver");
      expect(seen!.labels!.get("M1")).toBe("Brake repair");
    });

    it.each(TABLES)("has no labels while the %s query is loading", (table) => {
      state.results[table] = { data: undefined, isLoading: true, error: undefined };
      render();
      expect(seen!.labels).toBeUndefined();
    });

    it.each(["DriverNames", "Vendors"] as const)(
      "reports the error of the %s query and has no labels and no costs",
      (table) => {
        const boom = new Error(`boom ${table}`);
        state.results[table] = { data: undefined, isLoading: false, error: boom };
        render();
        expect(seen!.error).toBe(boom);
        expect(seen!.labels).toBeUndefined();
        expect(seen!.costs).toBeUndefined();
      },
    );

    it("has labels, though empty, when there is nothing to name", () => {
      state.results.WorkTrackers = ready([]);
      state.results.MaintenanceEvents = ready([]);
      render();
      expect(seen!.labels).toEqual(new Map());
    });
  });
});
