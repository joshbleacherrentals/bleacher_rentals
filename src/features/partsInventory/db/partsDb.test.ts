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

// docs/specs/parts-inventory-page.md §4 and §8. Same harness as serviceWindowQueries.test.ts: the
// modules compile their SQL with the app's Kysely instance (behind a bound proxy), and the
// compiled text runs on an in-memory SQLite shaped like the local PowerSync database (booleans are
// 0/1). The writes are not run: their compiled statements are captured and read.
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

let sqlite: DatabaseSync;
const executed: CompiledQuery[] = [];

function run(compiled: CompiledQuery) {
  return sqlite.prepare(compiled.sql).all(...(compiled.parameters as any[])) as any[];
}

vi.mock("@/components/providers/SystemProvider", () => ({
  get db() {
    return boundDb;
  },
}));

vi.mock("@/lib/powersync/typedQuery", () => ({
  expect: () => undefined,
  typedExecute: (compiled: CompiledQuery) => {
    executed.push(compiled);
    return Promise.resolve();
  },
}));

const { buildPartsQuery, buildZonesQuery, buildDriversQuery, createPart, updatePart, deletePart } =
  await import("./partsDb");
const { buildCategoriesQuery, createCategory, renameCategory } = await import("./categoriesDb");
const { toPartRow } = await import("../utils/partRows");

beforeEach(() => {
  executed.length = 0;
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    create table "Zones" (id text primary key, display_name text);
    create table "Users" (id text primary key, first_name text, last_name text);
    create table "Drivers" (id text primary key, user_uuid text, is_active integer);
    create table "PartCategories" (id text primary key, name text, is_active integer, created_at text);
    create table "PartsInventory" (
      id text primary key, created_at text, zone_uuid text, driver_uuid text,
      part_category_uuid text, part_description text, quantity integer,
      unit_cost_cents integer, currency text, notes text, deleted integer
    );
  `);
});

function seedBasics() {
  sqlite.exec(`
    insert into "Zones" values ('z2', 'Zone 2'), ('z5', 'Zone 5');
    insert into "Users" values ('u1', 'Matt', 'Pilcher'), ('u2', 'Ann', 'Lee');
    insert into "Drivers" values ('d1', 'u1', 1), ('d2', 'u2', 0), ('d3', null, 1), ('d4', 'u2', 1);
    insert into "PartCategories" values
      ('c1', 'Jacks', 1, '2026-12-01'), ('c2', 'Tires', 0, '2026-12-01');
  `);
}

describe("buildPartsQuery", () => {
  it("reads the parts that are not deleted, with left joins to zone, driver, user and category", () => {
    const { sql, parameters } = buildPartsQuery();
    expect(sql).toContain('from "PartsInventory" as "p"');
    expect(sql).toContain('left join "Zones" as "z" on "z"."id" = "p"."zone_uuid"');
    expect(sql).toContain('left join "Drivers" as "d" on "d"."id" = "p"."driver_uuid"');
    expect(sql).toContain('left join "Users" as "u" on "u"."id" = "d"."user_uuid"');
    expect(sql).toContain(
      'left join "PartCategories" as "c" on "c"."id" = "p"."part_category_uuid"',
    );
    expect(sql).toContain('where "p"."deleted" = ?');
    expect(parameters).toEqual([0]);
  });

  it("returns the example row of the sheet with the driver, zone and category names", () => {
    seedBasics();
    sqlite.exec(`
      insert into "PartsInventory" values
        ('p1', '2026-12-04', 'z2', 'd1', 'c1', 'Amazon Drill Ready Jacks', 2, 13460, 'USD',
         'Sent x2 amazon jacks to test on unit 27', 0);
    `);
    const rows = run(buildPartsQuery()).map(toPartRow);
    expect(rows).toEqual([
      {
        id: "p1",
        zoneId: "z2",
        zoneName: "Zone 2",
        driverId: "d1",
        driverName: "Matt Pilcher",
        driverHasNoUser: false,
        categoryId: "c1",
        categoryName: "Jacks",
        description: "Amazon Drill Ready Jacks",
        quantity: 2,
        unitCostCents: 13460,
        currency: "USD",
        notes: "Sent x2 amazon jacks to test on unit 27",
        createdAt: "2026-12-04",
      },
    ]);
  });

  it("leaves out a deleted row", () => {
    seedBasics();
    sqlite.exec(`
      insert into "PartsInventory" values
        ('live', '2026-12-04', 'z2', null, 'c1', null, 1, null, 'USD', null, 0),
        ('gone', '2026-12-04', 'z2', null, 'c1', null, 1, null, 'USD', null, 1);
    `);
    expect(run(buildPartsQuery()).map((r) => r.id)).toEqual(["live"]);
  });

  it("keeps a row whose zone, driver or category has not synced yet, with nulls there", () => {
    sqlite.exec(`
      insert into "PartsInventory" values
        ('p1', '2026-12-04', 'zx', 'dx', 'cx', null, 3, null, 'CAD', null, 0);
    `);
    const [row] = run(buildPartsQuery()).map(toPartRow);
    expect(row.id).toBe("p1");
    expect(row.zoneId).toBe("zx");
    expect(row.zoneName).toBeNull();
    expect(row.categoryId).toBe("cx");
    expect(row.categoryName).toBeNull();
    expect(row.driverId).toBe("dx");
    expect(row.driverHasNoUser).toBe(true);
    expect(row.currency).toBe("CAD");
  });

  it("returns a part nobody holds with no driver", () => {
    seedBasics();
    sqlite.exec(`
      insert into "PartsInventory" values
        ('p1', '2026-12-04', 'z5', null, 'c2', null, 1, null, 'USD', null, 0);
    `);
    const [row] = run(buildPartsQuery()).map(toPartRow);
    expect(row.driverId).toBeNull();
    expect(row.driverName).toBeNull();
    expect(row.driverHasNoUser).toBe(false);
  });
});

describe("buildZonesQuery and buildDriversQuery", () => {
  it("reads every zone with its name", () => {
    seedBasics();
    const rows = run(buildZonesQuery());
    expect(rows).toHaveLength(2);
    expect(rows).toContainEqual({ id: "z2", name: "Zone 2" });
  });

  it("reads only the active drivers that have a user, with the user's name", () => {
    seedBasics();
    const rows = run(buildDriversQuery());
    expect(rows.map((r) => r.id).sort()).toEqual(["d1", "d4"]);
    expect(rows).toContainEqual({ id: "d1", firstName: "Matt", lastName: "Pilcher" });
    const { sql, parameters } = buildDriversQuery();
    expect(sql).toContain('inner join "Users" as "u" on "u"."id" = "d"."user_uuid"');
    expect(sql).toContain('where "d"."is_active" = ?');
    expect(parameters).toEqual([1]);
  });
});

describe("buildCategoriesQuery", () => {
  it("reads every category, the switched-off ones too", () => {
    seedBasics();
    const rows = run(buildCategoriesQuery());
    expect(rows).toHaveLength(2);
    expect(rows).toContainEqual({ id: "c1", name: "Jacks", is_active: 1 });
    expect(rows).toContainEqual({ id: "c2", name: "Tires", is_active: 0 });
    expect(buildCategoriesQuery().sql).not.toContain("where");
  });
});

describe("the writes of a part", () => {
  const write = {
    zoneId: "z2",
    driverId: "d1",
    categoryId: "c1",
    description: "Amazon Drill Ready Jacks",
    quantity: 2,
    unitCostCents: 13460,
    currency: "USD" as const,
    notes: "Sent x2",
  };

  it("createPart inserts a live row with a new id and the time, and returns the id", async () => {
    const id = await createPart(write);
    expect(executed).toHaveLength(1);
    const { sql, parameters } = executed[0];
    expect(sql).toBe(
      'insert into "PartsInventory" ("id", "created_at", "zone_uuid", "driver_uuid", "part_category_uuid", "part_description", "quantity", "unit_cost_cents", "currency", "notes", "deleted") values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    expect(parameters[0]).toBe(id);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Date(parameters[1] as string).toString()).not.toBe("Invalid Date");
    expect(parameters.slice(2)).toEqual([
      "z2",
      "d1",
      "c1",
      "Amazon Drill Ready Jacks",
      2,
      13460,
      "USD",
      "Sent x2",
      0,
    ]);
  });

  it("createPart writes the empty fields as null", async () => {
    await createPart({
      ...write,
      driverId: null,
      description: null,
      unitCostCents: null,
      notes: null,
    });
    const { parameters } = executed[0];
    expect(parameters.slice(2)).toEqual(["z2", null, "c1", null, 2, null, "USD", null, 0]);
  });

  it("updatePart sets the eight fields of the form and nothing else, for one id", async () => {
    await updatePart("p1", write);
    const { sql, parameters } = executed[0];
    expect(sql).toBe(
      'update "PartsInventory" set "zone_uuid" = ?, "driver_uuid" = ?, "part_category_uuid" = ?, "part_description" = ?, "quantity" = ?, "unit_cost_cents" = ?, "currency" = ?, "notes" = ? where "id" = ?',
    );
    expect(parameters).toEqual([
      "z2",
      "d1",
      "c1",
      "Amazon Drill Ready Jacks",
      2,
      13460,
      "USD",
      "Sent x2",
      "p1",
    ]);
  });

  it("deletePart sets deleted to 1 for one id, and deletes no row", async () => {
    await deletePart("p1");
    const { sql, parameters } = executed[0];
    expect(sql).toBe('update "PartsInventory" set "deleted" = ? where "id" = ?');
    expect(parameters).toEqual([1, "p1"]);
    expect(sql).not.toMatch(/^delete/);
  });
});

describe("the writes of a category", () => {
  it("createCategory inserts an active category with a new id and the time, and returns the id", async () => {
    const id = await createCategory("Jacks");
    const { sql, parameters } = executed[0];
    expect(sql).toBe(
      'insert into "PartCategories" ("id", "name", "is_active", "created_at") values (?, ?, ?, ?)',
    );
    expect(parameters[0]).toBe(id);
    expect(parameters[1]).toBe("Jacks");
    expect(parameters[2]).toBe(1);
    expect(new Date(parameters[3] as string).toString()).not.toBe("Invalid Date");
  });

  it("renameCategory sets the name of one category and nothing else", async () => {
    await renameCategory("c1", "Hydraulic jacks");
    const { sql, parameters } = executed[0];
    expect(sql).toBe('update "PartCategories" set "name" = ? where "id" = ?');
    expect(parameters).toEqual(["Hydraulic jacks", "c1"]);
  });
});
