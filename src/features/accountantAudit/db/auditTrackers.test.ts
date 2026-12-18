import { describe, expect, it, beforeEach, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import {
  Kysely,
  DummyDriver,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
  type CompiledQuery,
} from "kysely";

// docs/specs/accountant-audit-03-tracker-data.md §5. Same harness as
// workTrackers/db/workTrackerGroupPaid.test.ts: the module compiles its SQL with the app's Kysely
// instance and the compiled text runs against a real SQLite database shaped like the local
// PowerSync one (booleans are 0/1), so this checks what the queries do, not how they are spelled.
const testDb = new Kysely<any>({
  dialect: {
    createAdapter: () => new SqliteAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (d) => new SqliteIntrospector(d),
    createQueryCompiler: () => new SqliteQueryCompiler(),
  },
});

// The app's `db` is not a bare Kysely: SystemProvider hands out a lazy proxy that `bind`s every
// function it returns. That strips the helper methods off `db.fn` (`db.fn.countAll` is undefined
// there), so the module has to be tested through the same proxy, or a query that only works on a
// bare Kysely passes here and throws in the browser.
const boundDb = new Proxy({} as Kysely<any>, {
  get(_target, prop) {
    const value = (testDb as any)[prop];
    return typeof value === "function" ? value.bind(testDb) : value;
  },
});

let sqlite: DatabaseSync;

function run(compiled: CompiledQuery) {
  return sqlite.prepare(compiled.sql).all(...(compiled.parameters as any[])) as any[];
}

vi.mock("@/components/providers/SystemProvider", () => ({
  get db() {
    return boundDb;
  },
}));

const { buildAuditTrackersQuery, buildAuditTrackerCountQuery, buildAuditTrackersExportQuery } =
  await import("./auditTrackers");
const { toAuditRow } = await import("../utils/auditRows");

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    create table "WorkTrackers" (
      id text primary key, driver_uuid text, date text, status text,
      pickup_time_start text, bleacher_uuid text, actual_bleacher_uuid text,
      work_tracker_type_uuid text, pickup_address_uuid text, dropoff_address_uuid text,
      worktracker_group_uuid text, drive_minutes integer, distance_meters integer
    );
    create table "WorkTrackerGroups" (
      id text primary key, driver_uuid text, week_start text, week_end text, is_paid integer
    );
    create table "Bleachers" (id text primary key, bleacher_number integer);
    create table "WorkTrackerTypes" (id text primary key, code text, display_name text);
    create table "Addresses" (
      id text primary key, street text, city text, state_province text, zip_postal text
    );
  `);
});

type TrackerSeed = {
  id: string;
  driver?: string;
  date?: string | null;
  status?: string;
  pickupTime?: string | null;
  bleacher?: string | null;
  actualBleacher?: string | null;
  type?: string | null;
  pickup?: string | null;
  dropoff?: string | null;
  /** Undefined: the driver's group of the tracker's own week, made on the spot (spec 06 D2, D11). */
  group?: string | null;
  minutes?: number | null;
  meters?: number | null;
};

/** The Monday of the week of a `YYYY-MM-DD` date. */
function mondayOf(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
function sundayOf(date: string): string {
  const d = new Date(`${mondayOf(date)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 6);
  return d.toISOString().slice(0, 10);
}

function addTracker(seed: TrackerSeed) {
  const t = {
    driver: "d1",
    date: "2026-09-22" as string | null,
    status: "completed",
    pickupTime: null as string | null,
    bleacher: null as string | null,
    actualBleacher: null as string | null,
    type: null as string | null,
    pickup: null as string | null,
    dropoff: null as string | null,
    group: undefined as string | null | undefined,
    minutes: null as number | null,
    meters: null as number | null,
    ...seed,
  };
  // Spec 06 D11: the driver page lists the trackers of the driver's weeks, taken by the group. A
  // tracker made without a group gets the (unpaid) group of its driver and its own week.
  if (t.group === undefined) {
    const day = t.date ?? "2026-09-22";
    t.group = `auto-${t.driver}-${mondayOf(day)}`;
    sqlite
      .prepare(
        `insert or ignore into "WorkTrackerGroups" (id, driver_uuid, week_start, week_end, is_paid)
         values (?, ?, ?, ?, 0)`,
      )
      .run(t.group, t.driver, mondayOf(day), sundayOf(day));
  }
  sqlite
    .prepare(
      `insert into "WorkTrackers"
         (id, driver_uuid, date, status, pickup_time_start, bleacher_uuid, actual_bleacher_uuid,
          work_tracker_type_uuid, pickup_address_uuid, dropoff_address_uuid,
          worktracker_group_uuid, drive_minutes, distance_meters)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      t.id,
      t.driver,
      t.date,
      t.status,
      t.pickupTime,
      t.bleacher,
      t.actualBleacher,
      t.type,
      t.pickup,
      t.dropoff,
      t.group,
      t.minutes,
      t.meters,
    );
}

function addGroup(id: string, driver: string, weekStart: string, isPaid: number | null) {
  sqlite
    .prepare(
      `insert into "WorkTrackerGroups" (id, driver_uuid, week_start, week_end, is_paid)
       values (?, ?, ?, ?, ?)`,
    )
    .run(id, driver, weekStart, sundayOf(weekStart), isPaid);
}

function addBleacher(id: string, number: number) {
  sqlite.prepare(`insert into "Bleachers" (id, bleacher_number) values (?, ?)`).run(id, number);
}

function addType(id: string, code: string, displayName: string) {
  sqlite
    .prepare(`insert into "WorkTrackerTypes" (id, code, display_name) values (?, ?, ?)`)
    .run(id, code, displayName);
}

function addAddress(id: string, street: string, city: string) {
  sqlite
    .prepare(
      `insert into "Addresses" (id, street, city, state_province, zip_postal)
       values (?, ?, ?, 'AB', 'T2P 1A1')`,
    )
    .run(id, street, city);
}

// Spec 05: the queries take the date range. Most of the older cases run on All time (no limit).
type Range = { from: string | null; to: string | null };
const ALL_TIME: Range = { from: null, to: null };

const page = (driver: string | null, pageNumber = 1, pageSize = 25, range: Range = ALL_TIME) =>
  run(buildAuditTrackersQuery(driver, range, pageNumber, pageSize)).map(toAuditRow);

const idsOf = (driver: string | null, pageNumber = 1, pageSize = 25, range: Range = ALL_TIME) =>
  page(driver, pageNumber, pageSize, range).map((r) => r.id);

const countOf = (driver: string | null, range: Range = ALL_TIME) =>
  run(buildAuditTrackerCountQuery(driver, range));

describe("which trackers are listed (D1)", () => {
  it("returns only the chosen driver's trackers", () => {
    addTracker({ id: "a1", driver: "d1" });
    addTracker({ id: "a2", driver: "d1", date: "2026-09-21" });
    addTracker({ id: "b1", driver: "d2" });

    expect(idsOf("d1")).toEqual(["a1", "a2"]);
    expect(idsOf("d2")).toEqual(["b1"]);
  });

  it("lists every status, none filtered out", () => {
    const statuses = [
      "draft",
      "released",
      "accepted",
      "dest_pickup",
      "pickup_inspection",
      "dest_dropoff",
      "dropoff_inspection",
      "completed",
      "cancelled",
      "declined",
      "abandoned",
    ];
    statuses.forEach((status, i) => addTracker({ id: `t${i}`, status, date: `2026-09-${10 + i}` }));

    const rows = page("d1");

    expect(rows).toHaveLength(statuses.length);
    expect(rows.map((r) => r.status).sort()).toEqual([...statuses].sort());
  });

  it("carries the columns the table needs (R7: no date window)", () => {
    addType("ty1", "trip", "Trip");
    addBleacher("b1", 12);
    addAddress("a1", "1 Main St", "Calgary");
    addAddress("a2", "9 Lake Rd", "Banff");
    addTracker({
      id: "t1",
      date: "2019-01-02",
      type: "ty1",
      bleacher: "b1",
      pickup: "a1",
      dropoff: "a2",
      minutes: 144,
      meters: 34400,
    });
    addTracker({ id: "t2", date: "2031-12-30" });

    expect(page("d1").find((r) => r.id === "t1")).toEqual({
      id: "t1",
      status: "completed",
      date: "2019-01-02",
      bleacherNumber: 12,
      typeCode: "trip",
      typeName: "Trip",
      pickup: { street: "1 Main St", city: "Calgary", stateProvince: "AB", zipPostal: "T2P 1A1" },
      dropoff: { street: "9 Lake Rd", city: "Banff", stateProvince: "AB", zipPostal: "T2P 1A1" },
      driveMinutes: 144,
      distanceMeters: 34400,
      payment: "not_paid",
    });
    expect(idsOf("d1")).toEqual(["t2", "t1"]);
  });
});

describe("the order (D5, R3)", () => {
  it("puts the newest date first", () => {
    addTracker({ id: "old", date: "2026-09-01" });
    addTracker({ id: "new", date: "2026-09-20" });
    addTracker({ id: "mid", date: "2026-09-10" });

    expect(idsOf("d1")).toEqual(["new", "mid", "old"]);
  });

  it("orders one day by pickup time, Any Time (no pickup time) last in the day", () => {
    addTracker({ id: "late", date: "2026-09-20", pickupTime: "14:00:00" });
    addTracker({ id: "any", date: "2026-09-20", pickupTime: null });
    addTracker({ id: "early", date: "2026-09-20", pickupTime: "08:30:00" });
    addTracker({ id: "next-day", date: "2026-09-21", pickupTime: null });

    expect(idsOf("d1")).toEqual(["next-day", "early", "late", "any"]);
  });

  it("breaks ties by id so equal rows never swap places", () => {
    // Inserted against the id order on purpose: only a tie-break on id can put them right.
    addTracker({ id: "b", date: "2026-09-05", pickupTime: "09:00:00" });
    addTracker({ id: "a", date: "2026-09-05", pickupTime: "09:00:00" });
    addTracker({ id: "d", date: "2026-09-05", pickupTime: null });
    addTracker({ id: "c", date: "2026-09-05", pickupTime: null });

    expect(idsOf("d1")).toEqual(["a", "b", "c", "d"]);
  });
});

describe("paging (D6, R3)", () => {
  beforeEach(() => {
    for (let day = 1; day <= 5; day++) addTracker({ id: `t${day}`, date: `2026-09-0${day}` });
    addTracker({ id: "other-1", driver: "d2" });
    addTracker({ id: "other-2", driver: "d2" });
  });

  it("gives pages of 2, 2 and 1 rows over 5 trackers, none twice, none missing", () => {
    const first = idsOf("d1", 1, 2);
    const second = idsOf("d1", 2, 2);
    const third = idsOf("d1", 3, 2);

    expect([first.length, second.length, third.length]).toEqual([2, 2, 1]);
    expect([...first, ...second, ...third]).toEqual(["t5", "t4", "t3", "t2", "t1"]);
  });

  it("gives no rows past the last page", () => {
    expect(idsOf("d1", 4, 2)).toEqual([]);
  });

  it("counts the driver's trackers, not the page and not other drivers'", () => {
    expect(countOf("d1")).toEqual([{ total: 5 }]);
    expect(countOf("d2")).toEqual([{ total: 2 }]);
    expect(countOf("nobody")).toEqual([{ total: 0 }]);
  });
});

describe("Paid / Not paid through the tracker's own group link (D2, R1, R5, A1)", () => {
  it("is paid for a tracker linked to a paid group", () => {
    addGroup("g1", "d1", "2026-09-21", 1);
    addTracker({ id: "t1", group: "g1" });

    expect(page("d1")[0].payment).toBe("paid");
  });

  it("is not_paid for a tracker linked to an unpaid group (is_paid 0)", () => {
    addGroup("g1", "d1", "2026-09-21", 0);
    addTracker({ id: "t1", group: "g1" });

    expect(page("d1")[0].payment).toBe("not_paid");
  });

  it("is not_paid for a tracker linked to a group whose is_paid is null", () => {
    addGroup("g1", "d1", "2026-09-21", null);
    addTracker({ id: "t1", group: "g1" });

    expect(page("d1")[0].payment).toBe("not_paid");
  });

  it("does not list a tracker with a null worktracker_group_uuid (spec 06 D11)", () => {
    addGroup("g1", "d1", "2026-09-21", 1);
    addTracker({ id: "t1", group: null });

    expect(page("d1")).toEqual([]);
  });

  it("does not list a tracker whose group row is not on the device (spec 06 D11)", () => {
    addGroup("g1", "d1", "2026-09-21", 1);
    addTracker({ id: "t1", group: "g-missing" });

    expect(page("d1")).toEqual([]);
  });

  it("does not list a tracker of another driver's group", () => {
    addGroup("g2", "d2", "2026-09-21", 1);
    addTracker({ id: "t1", driver: "d1", group: "g2" });

    expect(page("d1")).toEqual([]);
    expect(page("d2").map((r) => r.id)).toEqual(["t1"]);
  });

  it("follows the linked group and nothing else", () => {
    // A paid group of the same driver and week that the tracker is not linked to.
    addGroup("g-paid", "d1", "2026-09-21", 1);
    addGroup("g-linked", "d1", "2026-09-21", 0);
    addTracker({ id: "t1", date: "2026-09-22", group: "g-linked" });
    // No link at all, although a paid group of its driver and week exists: not listed.
    addTracker({ id: "t2", date: "2026-09-23", group: null });

    const byId = Object.fromEntries(page("d1").map((r) => [r.id, r.payment]));
    expect(byId).toEqual({ t1: "not_paid" });
  });

  it("gives two trackers linked to one group the same status, without repeating a row", () => {
    addGroup("g1", "d1", "2026-09-21", 1);
    addTracker({ id: "t1", date: "2026-09-22", group: "g1" });
    addTracker({ id: "t2", date: "2026-09-23", group: "g1" });

    const rows = page("d1");
    expect(rows.map((r) => [r.id, r.payment])).toEqual([
      ["t2", "paid"],
      ["t1", "paid"],
    ]);
  });
});

describe("the bleacher (D3)", () => {
  it("is the assigned one, even when the driver confirmed another", () => {
    addBleacher("b-assigned", 7);
    addBleacher("b-actual", 9);
    addTracker({ id: "t1", bleacher: "b-assigned", actualBleacher: "b-actual" });

    expect(page("d1")[0].bleacherNumber).toBe(7);
  });
});

describe("a missing part leaves the tracker listed (R6)", () => {
  it("lists a tracker whose type, bleacher and address rows are missing, with nulls", () => {
    addTracker({
      id: "t1",
      type: "ty-gone",
      bleacher: "b-gone",
      pickup: "a-gone",
      dropoff: "a-gone-too",
    });

    expect(page("d1")).toEqual([
      {
        id: "t1",
        status: "completed",
        date: "2026-09-22",
        bleacherNumber: null,
        typeCode: null,
        typeName: null,
        pickup: null,
        dropoff: null,
        driveMinutes: null,
        distanceMeters: null,
        // The tracker is listed through its group, which here is unpaid.
        payment: "not_paid",
      },
    ]);
  });

  it("lists a tracker with no links at all", () => {
    addTracker({ id: "t1" });

    expect(idsOf("d1")).toEqual(["t1"]);
  });

  it("keeps a present address when the other one is missing", () => {
    addAddress("a1", "1 Main St", "Calgary");
    addTracker({ id: "t1", pickup: "a1", dropoff: "a-gone" });

    const [row] = page("d1");
    expect(row.pickup).toMatchObject({ street: "1 Main St" });
    expect(row.dropoff).toBeNull();
  });
});

describe("no driver chosen", () => {
  it("returns no rows and a count of 0 for the sentinel driver", () => {
    addTracker({ id: "t1", driver: "d1" });

    expect(run(buildAuditTrackersQuery(null, ALL_TIME, 1, 25))).toEqual([]);
    expect(countOf(null)).toEqual([{ total: 0 }]);
  });
});

describe("the date range: whole weeks (spec 06 D3, D11)", () => {
  // Weeks (Monday-Sunday): a Oct 19-25, b and c Nov 2-8 (the Tuesday and the Wednesday), d Nov
  // 16-22, e Nov 30-Dec 6, f Dec 14-20.
  beforeEach(() => {
    addTracker({ id: "a", date: "2026-10-20" });
    addTracker({ id: "b", date: "2026-11-03" });
    addTracker({ id: "c", date: "2026-11-04" });
    addTracker({ id: "d", date: "2026-11-18" });
    addTracker({ id: "e", date: "2026-12-02" });
    addTracker({ id: "f", date: "2026-12-15" });
    addTracker({ id: "other-driver", driver: "d2", date: "2026-11-18" });
  });
  const CUT: Range = { from: "2026-11-04", to: "2026-11-18" };

  it("lists the whole week that the range cuts, trackers dated before From included", () => {
    // b is dated Nov 3, before From, but its week (Nov 2-8) has days in the range.
    expect(idsOf("d1", 1, 25, CUT)).toEqual(["d", "c", "b"]);
  });

  it("lists a week when any of its seven days is in the range, ends included", () => {
    expect(idsOf("d1", 1, 25, { from: "2026-11-08", to: "2026-11-08" })).toEqual(["c", "b"]);
    expect(idsOf("d1", 1, 25, { from: "2026-11-02", to: "2026-11-02" })).toEqual(["c", "b"]);
    expect(idsOf("d1", 1, 25, { from: "2026-11-09", to: "2026-11-15" })).toEqual([]);
  });

  it("with only From there is no upper limit, with only To no lower one", () => {
    expect(idsOf("d1", 1, 25, { from: "2026-12-03", to: null })).toEqual(["f", "e"]);
    expect(idsOf("d1", 1, 25, { from: null, to: "2026-10-25" })).toEqual(["a"]);
  });

  it("counts the same trackers the page lists", () => {
    expect(countOf("d1", CUT)).toEqual([{ total: 3 }]);
    expect(countOf("d1", { from: "2026-12-03", to: null })).toEqual([{ total: 2 }]);
    expect(countOf("d1", ALL_TIME)).toEqual([{ total: 6 }]);
    expect(countOf("d1", { from: "2027-01-01", to: null })).toEqual([{ total: 0 }]);
  });

  it("pages inside the range: the total is the listed weeks', not the driver's", () => {
    expect(idsOf("d1", 1, 2, CUT)).toEqual(["d", "c"]);
    expect(idsOf("d1", 2, 2, CUT)).toEqual(["b"]);
    expect(idsOf("d1", 3, 2, CUT)).toEqual([]);
  });

  it("lists a tracker by its group, whatever its own date (and even with no date)", () => {
    addGroup("g-long", "d1", "2026-11-02", 0);
    addTracker({ id: "late", date: "2026-12-30", group: "g-long" });
    addTracker({ id: "nodate", date: null, group: "g-long" });

    expect(idsOf("d1", 1, 25, { from: "2026-11-02", to: "2026-11-02" })).toContain("late");
    expect(idsOf("d1", 1, 25, { from: "2026-11-02", to: "2026-11-02" })).toContain("nodate");
    // The week of Nov 2-8 holds b, c, late and nodate.
    expect(countOf("d1", { from: "2026-11-02", to: "2026-11-02" })).toEqual([{ total: 4 }]);
  });

  it("an inverted range lists and counts nothing", () => {
    const inverted: Range = { from: "2026-11-30", to: "2026-11-01" };
    expect(idsOf("d1", 1, 25, inverted)).toEqual([]);
    expect(countOf("d1", inverted)).toEqual([{ total: 0 }]);
  });

  it("the page's rows and the count agree for the same range (the Trips figure of the table)", () => {
    const total = (countOf("d1", CUT)[0] as { total: number }).total;
    expect(idsOf("d1", 1, 100, CUT)).toHaveLength(total);
  });
});

// The Export to CSV button of the Audit tab: every tracker of the driver in the range, not a page.
describe("the export query (every tracker in the range)", () => {
  const exportIds = (driver: string | null, range: Range = ALL_TIME) =>
    run(buildAuditTrackersExportQuery(driver, range)).map((r) => toAuditRow(r).id);

  it("lists what all the pages list together, in the same order", () => {
    addTracker({ id: "a", date: "2026-09-01" });
    addTracker({ id: "b", date: "2026-09-03" });
    addTracker({ id: "c", date: "2026-09-03", pickupTime: "08:00:00" });
    addTracker({ id: "d", date: "2026-09-05" });
    addTracker({ id: "e", date: "2026-09-07" });

    const pages = [1, 2, 3].flatMap((n) => idsOf("d1", n, 2));
    expect(exportIds("d1")).toEqual(pages);
    expect(exportIds("d1")).toHaveLength(5);
  });

  it("is narrowed by the range, ends included, and is the driver's own", () => {
    addTracker({ id: "a", date: "2026-09-01" });
    addTracker({ id: "b", date: "2026-09-15" });
    addTracker({ id: "c", date: "2026-09-30" });
    addTracker({ id: "other", driver: "d2", date: "2026-09-15" });

    // The range cuts no week here: Sep 14-20 and Sep 28-Oct 4 are listed whole.
    expect(exportIds("d1", { from: "2026-09-15", to: "2026-09-30" })).toEqual(["c", "b"]);
  });

  it("lists a tracker by its group (dated or not), and lists nothing for no driver", () => {
    addGroup("g1", "d1", "2026-08-31", 0);
    addTracker({ id: "nodate", date: null, group: "g1" });
    addTracker({ id: "dated", date: "2026-09-01", group: "g1" });
    addTracker({ id: "no-group", date: "2026-09-02", group: null });

    expect(exportIds("d1").sort()).toEqual(["dated", "nodate"]);
    expect(exportIds(null)).toEqual([]);
  });

  it("carries the same columns as a page, so one row builder serves both", () => {
    addGroup("g1", "d1", "2026-09-21", 1);
    addBleacher("bl1", 12);
    addType("t1", "pickup", "Pickup");
    addTracker({ id: "a", bleacher: "bl1", type: "t1", group: "g1", minutes: 90, meters: 16093 });

    const [row] = run(buildAuditTrackersExportQuery("d1", ALL_TIME)).map(toAuditRow);
    expect(row).toMatchObject({
      id: "a",
      bleacherNumber: 12,
      typeName: "Pickup",
      driveMinutes: 90,
      distanceMeters: 16093,
      payment: "paid",
    });
  });
});
