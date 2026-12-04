import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  Kysely,
  DummyDriver,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
  type CompiledQuery,
} from "kysely";

const testDb = new Kysely<any>({
  dialect: {
    createAdapter: () => new SqliteAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (d) => new SqliteIntrospector(d),
    createQueryCompiler: () => new SqliteQueryCompiler(),
  },
});

const executed: CompiledQuery[] = [];
// Controls what the BleacherTypes lookup returns (empty = "create new").
let bleacherTypeLookup: { id: string }[] = [];
// The queries the read hooks compiled, and the rows the test hands back to them.
const readQueries: CompiledQuery[] = [];
let readRows: unknown[] = [];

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
  typedGetAll: (compiled: CompiledQuery) => {
    executed.push(compiled);
    return Promise.resolve(bleacherTypeLookup);
  },
  // The write functions do not use it; the list and single-bleacher hooks do, and the test reads
  // the query they compiled and feeds them rows.
  useTypedQuery: (compiled: CompiledQuery) => {
    readQueries.push(compiled);
    return { data: readRows };
  },
}));

// The hooks call useMemo; outside a render it only has to run its function.
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return { ...actual, useMemo: (fn: () => unknown) => fn() };
});

vi.mock("sonner", () => ({ toast: { custom: vi.fn(), success: vi.fn(), error: vi.fn() } }));

import {
  insertBleacher,
  updateBleacher,
  setBleacherDeleted,
  useBleacherByNumber,
  useBleachersQuery,
} from "./db";

const baseFields = {
  bleacher_number: 42,
  bleacher_rows: 10,
  bleacher_seats: 300,
  nvis_pdf_path: null,
};

beforeEach(() => {
  executed.length = 0;
  readQueries.length = 0;
  readRows = [];
  bleacherTypeLookup = [];
});

describe("insertBleacher", () => {
  it("creates a BleacherType when none exists, then inserts the bleacher with deleted=0", async () => {
    await insertBleacher({ ...baseFields, zone_uuid: "zone-1" });

    // 1) lookup, 2) create type, 3) insert bleacher
    expect(executed).toHaveLength(3);
    expect(executed[0].sql).toContain('from "BleacherTypes"');
    expect(executed[1].sql).toContain('insert into "BleacherTypes"');
    const insert = executed[2];
    expect(insert.sql).toContain('insert into "Bleachers"');
    expect(insert.parameters).toContain(42);
    expect(insert.parameters).toContain("zone-1");
    expect(insert.parameters).toContain(0); // deleted flag
  });

  it("reuses an existing BleacherType (no create)", async () => {
    bleacherTypeLookup = [{ id: "type-existing" }];
    await insertBleacher(baseFields);

    // 1) lookup, 2) insert bleacher (no type create)
    expect(executed).toHaveLength(2);
    expect(executed[1].sql).toContain('insert into "Bleachers"');
    expect(executed[1].parameters).toContain("type-existing");
  });
});

describe("updateBleacher", () => {
  it("updates the bleacher by id and links the resolved bleacher type", async () => {
    bleacherTypeLookup = [{ id: "type-7" }];
    await updateBleacher({ id: "bl-1", ...baseFields, zone_uuid: null });

    expect(executed).toHaveLength(2); // lookup + update
    const update = executed[1];
    expect(update.sql).toContain('update "Bleachers"');
    expect(update.sql).toContain('where "id" = ?');
    expect(update.parameters).toContain("bl-1");
    expect(update.parameters).toContain("type-7");
  });
});

// docs/specs/bleacher-models-and-asset-value.md §3.2, §3.3 and §6: the model and the asset value
// travel with the other fields, and the list reads the model's name through the new link.
describe("the model and the asset value", () => {
  it("insertBleacher carries model_uuid and asset_value_cents", async () => {
    bleacherTypeLookup = [{ id: "type-1" }];
    await insertBleacher({ ...baseFields, model_uuid: "model-1", asset_value_cents: 6400050 });

    const insert = executed[1];
    expect(insert.sql).toContain('"model_uuid"');
    expect(insert.sql).toContain('"asset_value_cents"');
    expect(insert.parameters).toContain("model-1");
    expect(insert.parameters).toContain(6400050);
  });

  it("updateBleacher carries model_uuid and asset_value_cents, and can clear them to null", async () => {
    bleacherTypeLookup = [{ id: "type-1" }];
    await updateBleacher({
      id: "bl-1",
      ...baseFields,
      model_uuid: null,
      asset_value_cents: null,
    });

    const update = executed[1];
    expect(update.sql).toContain('"model_uuid" = ?');
    expect(update.sql).toContain('"asset_value_cents" = ?');
    expect(update.parameters.filter((p) => p === null).length).toBeGreaterThanOrEqual(2);
  });

  it("the list query joins BleacherModels and selects the model's name and the value", () => {
    useBleachersQuery(false);

    const { sql } = readQueries[0];
    expect(sql).toContain('left join "BleacherModels" as "m" on "m"."id" = "b"."model_uuid"');
    expect(sql).toContain('"m"."name" as "model_name"');
    expect(sql).toContain('"b"."asset_value_cents"');
  });

  it("the list turns a row into modelName and assetValueCents, and keeps null as null", () => {
    readRows = [
      {
        bleacher_number: 26,
        bleacher_rows: 15,
        bleacher_seats: 450,
        deleted: 0,
        model_name: "TSP15-450",
        asset_value_cents: 6400050,
        zone_uuid: null,
        zone_name: null,
      },
      {
        bleacher_number: 27,
        bleacher_rows: 15,
        bleacher_seats: 450,
        deleted: 0,
        model_name: null,
        asset_value_cents: null,
        zone_uuid: null,
        zone_name: null,
      },
    ];

    const [withBoth, withNone] = useBleachersQuery(false);

    expect(withBoth).toMatchObject({ modelName: "TSP15-450", assetValueCents: 6400050 });
    expect(withNone).toMatchObject({ modelName: null, assetValueCents: null });
  });

  it("a value of zero stays zero in the list: it is a value, not an empty field", () => {
    readRows = [
      {
        bleacher_number: 28,
        bleacher_rows: 4,
        bleacher_seats: 20,
        deleted: 0,
        model_name: null,
        asset_value_cents: 0,
        zone_uuid: null,
        zone_name: null,
      },
    ];

    expect(useBleachersQuery(false)[0].assetValueCents).toBe(0);
  });

  it("the single-bleacher query selects model_uuid and asset_value_cents for the form", () => {
    useBleacherByNumber(26);

    const { sql } = readQueries[0];
    expect(sql).toContain('"b"."model_uuid"');
    expect(sql).toContain('"b"."asset_value_cents"');
  });
});

describe("setBleacherDeleted", () => {
  it("sets deleted=1 when deleting", async () => {
    await setBleacherDeleted("bl-9", true);
    expect(executed).toHaveLength(1);
    expect(executed[0].sql).toContain('update "Bleachers"');
    expect(executed[0].parameters).toContain(1);
    expect(executed[0].parameters).toContain("bl-9");
  });

  it("sets deleted=0 when restoring", async () => {
    await setBleacherDeleted("bl-9", false);
    expect(executed[0].parameters).toContain(0);
  });
});
