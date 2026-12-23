import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";

// The query is built when the module loads, so the Kysely stand-in must exist before the import.
const testDb = await vi.hoisted(async () => {
  const kysely = await import("kysely");
  return new kysely.Kysely<any>({
    dialect: {
      createAdapter: () => new kysely.SqliteAdapter(),
      createDriver: () => new kysely.DummyDriver(),
      createIntrospector: (db) => new kysely.SqliteIntrospector(db),
      createQueryCompiler: () => new kysely.SqliteQueryCompiler(),
    },
  });
});

vi.mock("@/components/providers/SystemProvider", () => ({
  get db() {
    return testDb;
  },
}));

import { bleacherQueries } from "./usePsBleachers";

let sqlite: DatabaseSync;

function run(query: { sql: string; parameters: readonly unknown[] }) {
  return sqlite.prepare(query.sql).all(...(query.parameters as any[])) as Record<string, unknown>[];
}

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE Bleachers (id TEXT, bleacher_number INTEGER, bleacher_rows INTEGER,
      bleacher_seats INTEGER, bleacher_type_uuid TEXT, linxup_device_id TEXT,
      summer_account_manager_uuid TEXT, winter_account_manager_uuid TEXT,
      summer_home_base_uuid TEXT, winter_home_base_uuid TEXT, zone_uuid TEXT,
      storage_location_uuid TEXT, deleted INTEGER);
    INSERT INTO Bleachers (id, bleacher_number, deleted) VALUES ('b2', 2, 1), ('b1', 1, 0), ('b3', 3, 0);
  `);
});

describe("dashboard bleachers query", () => {
  it("leaves deleted bleachers out by default", () => {
    expect(run(bleacherQueries.live).map((r) => r.id)).toEqual(["b1", "b3"]);
  });

  it("brings deleted bleachers back, flagged, when asked", () => {
    const rows = run(bleacherQueries.withDeleted);
    expect(rows.map((r) => [r.id, r.deleted])).toEqual([
      ["b1", 0],
      ["b2", 1],
      ["b3", 0],
    ]);
  });
});
