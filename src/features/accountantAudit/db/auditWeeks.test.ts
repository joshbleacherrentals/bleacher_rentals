import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import {
  DummyDriver,
  Kysely,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
} from "kysely";

// docs/specs/accountant-audit-06-weeks-under-driver.md §2.3, §4 (D2, D3, D4). The same harness as
// auditTrackers.test.ts: the module compiles its SQL with the app's Kysely instance, behind the
// same bound proxy the app uses, and the text runs on a real SQLite database.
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

const { buildAuditWeeksQuery } = await import("./auditWeeks");
const { foldAuditWeeks } = await import("../utils/auditWeeks");

let sqlite: DatabaseSync;
type Range = { from: string | null; to: string | null };
const ALL: Range = { from: null, to: null };

const weekRows = (range: Range = ALL) => {
  const compiled = buildAuditWeeksQuery(range).compile();
  return sqlite.prepare(compiled.sql).all(...(compiled.parameters as any[])) as any[];
};
const drivers = (range: Range = ALL) => foldAuditWeeks(weekRows(range));
const byDriver = (range: Range = ALL) =>
  Object.fromEntries(drivers(range).map((r) => [r.driverUuid, r]));
const weekIds = (range: Range = ALL, driver = "d1") =>
  (byDriver(range)[driver]?.weeks ?? []).map((w) => w.groupId);

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    create table "WorkTrackers" (
      id text primary key, driver_uuid text, date text, status text, worktracker_group_uuid text,
      distance_meters integer, drive_minutes integer, pay_cents integer
    );
    create table "WorkTrackerGroups" (
      id text primary key, driver_uuid text, week_start text, week_end text, is_paid integer
    );
    create table "Drivers" (id text primary key, user_uuid text, pay_currency text, tax_dec real);
    create table "Users" (id text primary key, first_name text, last_name text);
    insert into "Users" values ('u1', 'Ann', 'Lee'), ('u2', 'Bob', 'Stone'), ('u3', 'Cy', 'Park');
    insert into "Drivers" values ('d1', 'u1', 'CAD', 13), ('d2', 'u2', 'USD', 0), ('d3', 'u3', null, null);
    -- Weeks (Monday-Sunday) of November and December 2026.
    insert into "WorkTrackerGroups" values
      ('w1', 'd1', '2026-11-23', '2026-11-29', 1),
      ('w2', 'd1', '2026-11-30', '2026-12-06', 1),
      ('w3', 'd1', '2026-12-07', '2026-12-13', 0),
      ('w4', 'd1', '2026-12-14', '2026-12-20', null);
  `);
});

type Seed = {
  id: string;
  group?: string | null;
  driver?: string | null;
  date?: string | null;
  status?: string;
  meters?: number | null;
  minutes?: number | null;
  cents?: number | null;
};
function addTracker(seed: Seed) {
  const t = {
    group: "w3" as string | null,
    driver: "d1" as string | null,
    date: "2026-12-08" as string | null,
    status: "completed",
    meters: 1000 as number | null,
    minutes: 10 as number | null,
    cents: 5000 as number | null,
    ...seed,
  };
  sqlite
    .prepare(
      `insert into "WorkTrackers" (id, driver_uuid, date, status, worktracker_group_uuid, distance_meters, drive_minutes, pay_cents)
       values (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(t.id, t.driver, t.date, t.status, t.group, t.meters, t.minutes, t.cents);
}

describe("the sums of a week (D2, D5)", () => {
  it("adds distance, drive time and pay of the group's trips and counts one trip per tracker", () => {
    addTracker({ id: "a", meters: 1000, minutes: 10, cents: 5000 });
    addTracker({ id: "b", meters: 2500, minutes: 25, cents: 7500 });

    expect(weekRows()).toEqual([
      {
        group_id: "w3",
        driver_uuid: "d1",
        user_uuid: "u1",
        first_name: "Ann",
        last_name: "Lee",
        pay_currency: "CAD",
        tax_dec: 13,
        week_start: "2026-12-07",
        week_end: "2026-12-13",
        is_paid: 0,
        subtotal_cents: 12500,
        distance_meters: 3500,
        drive_minutes: 35,
        trip_count: 2,
      },
    ]);
  });

  it("gives one row per group and keeps the trips of two weeks apart", () => {
    addTracker({ id: "a", group: "w2", date: "2026-12-01", cents: 1000 });
    addTracker({ id: "b", group: "w3", date: "2026-12-08", cents: 2000 });

    const [driver] = drivers();
    expect(driver.weeks.map((w) => [w.groupId, w.subtotalCents])).toEqual([
      ["w3", 2000],
      ["w2", 1000],
    ]);
  });

  it("counts every status", () => {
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
    statuses.forEach((status, i) => addTracker({ id: `t${i}`, status }));

    expect(byDriver().d1.tripCount).toBe(statuses.length);
  });

  it("counts a null metric as 0", () => {
    addTracker({ id: "a", meters: null, minutes: null, cents: null });
    addTracker({ id: "b", meters: 400, minutes: null, cents: 100 });

    expect(byDriver().d1).toMatchObject({
      distanceMeters: 400,
      driveMinutes: 0,
      subtotalCents: 100,
      tripCount: 2,
    });
  });

  it("reads the group's own Paid flag and the driver's tax rate", () => {
    addTracker({ id: "a", group: "w1", date: "2026-11-24", cents: 10000 });
    addTracker({ id: "b", group: "w3", date: "2026-12-08", cents: 20000 });

    const [driver] = drivers();
    expect(driver.weeks.map((w) => [w.groupId, w.isPaid, w.taxCents])).toEqual([
      ["w3", false, 2600],
      ["w1", true, 1300],
    ]);
    expect(driver.paidCents).toBe(10000);
    expect(driver.subtotalCents).toBe(30000);
  });
});

describe("which trips belong to a week (D2)", () => {
  it("takes the trips by the group, not by the date of the trip", () => {
    // A trip whose date is outside the week but whose group is w3 is still in w3.
    addTracker({ id: "a", group: "w3", date: "2026-12-30", cents: 700 });

    expect(byDriver().d1.weeks[0]).toMatchObject({ groupId: "w3", subtotalCents: 700 });
  });

  it("leaves out a tracker with no group", () => {
    addTracker({ id: "a", group: null });

    expect(weekRows()).toEqual([]);
  });

  it("leaves out a group with no trips (D3)", () => {
    expect(weekRows()).toEqual([]);
  });

  it("gives the week to the group's driver", () => {
    addTracker({ id: "a", group: "w3", driver: "d2" });

    expect(Object.keys(byDriver())).toEqual(["d1"]);
  });

  it("leaves out a group whose driver has no Drivers row or no user row", () => {
    sqlite.exec(`
      insert into "Drivers" values ('d9', 'u-gone', 'USD', 0);
      insert into "WorkTrackerGroups" values ('wg', 'ghost', '2026-12-07', '2026-12-13', 0),
        ('wn', 'd9', '2026-12-07', '2026-12-13', 0);
    `);
    addTracker({ id: "a", group: "wg" });
    addTracker({ id: "b", group: "wn" });

    expect(weekRows()).toEqual([]);
  });

  it("gives one row per driver, with the driver's own currency", () => {
    sqlite.exec(`
      insert into "WorkTrackerGroups" values ('x2', 'd2', '2026-12-07', '2026-12-13', 0),
        ('x3', 'd3', '2026-12-07', '2026-12-13', 0);
    `);
    addTracker({ id: "a", group: "w3" });
    addTracker({ id: "b", group: "x2", driver: "d2" });
    addTracker({ id: "c", group: "x3", driver: "d3" });

    const rows = byDriver();
    expect(Object.keys(rows).sort()).toEqual(["d1", "d2", "d3"]);
    expect(rows.d1.payCurrency).toBe("CAD");
    expect(rows.d2.payCurrency).toBe("USD");
    expect(rows.d3.payCurrency).toBe("USD"); // empty currency counts as USD
    expect(rows.d3.weeks[0].taxCents).toBe(0); // empty rate is no tax
  });
});

describe("the range: whole weeks (D3, D4)", () => {
  beforeEach(() => {
    addTracker({ id: "a", group: "w1", date: "2026-11-24" });
    addTracker({ id: "b", group: "w2", date: "2026-12-01" });
    addTracker({ id: "c", group: "w3", date: "2026-12-08" });
    addTracker({ id: "d", group: "w4", date: "2026-12-15" });
  });

  it("lists a week when any of its seven days is in the range", () => {
    // 2026-12-06 is the Sunday of w2; 2026-12-14 is the Monday of w4.
    expect(weekIds({ from: "2026-12-06", to: "2026-12-14" })).toEqual(["w4", "w3", "w2"]);
  });

  it("lists a week the range cuts in half, with the whole week's sums", () => {
    // Wednesday 2026-12-09 to the end: w3 (Dec 7-13) is cut, its trip is dated Dec 8.
    const week = byDriver({ from: "2026-12-09", to: "2026-12-20" }).d1.weeks.find(
      (w) => w.groupId === "w3",
    );
    expect(week).toMatchObject({ subtotalCents: 5000, tripCount: 1 });
  });

  it("lists a week whose trips are all outside the range when its days overlap it", () => {
    expect(weekIds({ from: "2026-12-09", to: "2026-12-10" })).toEqual(["w3"]);
  });

  it("leaves out weeks wholly before or after the range", () => {
    expect(weekIds({ from: "2026-12-07", to: "2026-12-13" })).toEqual(["w3"]);
  });

  it("includes both ends: a range of the first or the last day of a week lists it", () => {
    expect(weekIds({ from: "2026-12-13", to: "2026-12-13" })).toEqual(["w3"]);
    expect(weekIds({ from: "2026-12-07", to: "2026-12-07" })).toEqual(["w3"]);
  });

  it("with only From, there is no upper limit", () => {
    expect(weekIds({ from: "2026-12-07", to: null })).toEqual(["w4", "w3"]);
  });

  it("with only To, there is no lower limit", () => {
    expect(weekIds({ from: null, to: "2026-11-29" })).toEqual(["w1"]);
  });

  it("with neither end, every week counts (All time)", () => {
    expect(weekIds(ALL)).toEqual(["w4", "w3", "w2", "w1"]);
  });

  it("the row of the driver is the sum of the listed whole weeks", () => {
    const d = byDriver({ from: "2026-12-09", to: "2026-12-20" }).d1;
    expect(d.tripCount).toBe(2); // w3 and w4, one trip each
    expect(d.subtotalCents).toBe(10000);
  });

  it("gives no row for a driver with no week in the range", () => {
    sqlite.exec(
      `insert into "WorkTrackerGroups" values ('x1', 'd2', '2025-01-06', '2025-01-12', 0)`,
    );
    addTracker({ id: "z", group: "x1", driver: "d2", date: "2025-01-07" });

    expect(Object.keys(byDriver({ from: "2026-11-01", to: "2026-12-31" }))).toEqual(["d1"]);
  });

  it("an inverted range gives nothing", () => {
    expect(weekRows({ from: "2026-12-20", to: "2026-11-01" })).toEqual([]);
  });
});
