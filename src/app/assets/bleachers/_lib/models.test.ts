import { beforeEach, describe, expect, it, vi } from "vitest";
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
// What the one-time read of the list returns inside addBleacherModel.
let listedModels: { id: string; name: string }[] = [];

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
    return Promise.resolve(listedModels);
  },
  useTypedQuery: () => ({ data: [] }),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return { ...actual, useMemo: (fn: () => unknown) => fn() };
});

import {
  EmptyModelNameError,
  ModelAlreadyExistsError,
  addBleacherModel,
  addModelMessage,
  buildBleacherModelsQuery,
  findModelByKey,
  modelKey,
} from "./models";

// docs/specs/bleacher-models-and-asset-value.md §3.1, §3.2, §6 and §10 (D3, D4).

beforeEach(() => {
  executed.length = 0;
  listedModels = [];
});

describe("modelKey (D4: case, spaces and hyphens do not count)", () => {
  it("gives tsp15450 for the three writings of one model", () => {
    expect(modelKey("TSP15-450")).toBe("tsp15450");
    expect(modelKey("TsP15- 450")).toBe("tsp15450");
    expect(modelKey("tsp 15 - 450")).toBe("tsp15450");
  });

  it("gives br7100 for BR7-100 and BR-7-100", () => {
    expect(modelKey("BR7-100")).toBe("br7100");
    expect(modelKey("BR-7-100")).toBe("br7100");
  });

  it("keeps SPEEDY 45 and Speedy4510 apart", () => {
    expect(modelKey("SPEEDY 45")).toBe("speedy45");
    expect(modelKey("Speedy4510")).toBe("speedy4510");
    expect(modelKey("SPEEDY 45")).not.toBe(modelKey("Speedy4510"));
  });

  it("removes only the space and the hyphen-minus, nothing else", () => {
    expect(modelKey("7 row, 120 seats")).toBe("7row,120seats");
    expect(modelKey("TSP15-450 (old version)")).toBe("tsp15450(oldversion)");
    // An en dash is not a hyphen-minus.
    expect(modelKey("BR7–100")).toBe("br7–100");
  });
});

describe("findModelByKey", () => {
  const models = [
    { id: "m1", name: "BR7-100" },
    { id: "m2", name: "TSP15-450" },
  ];

  it("finds the model with the same key and returns it with its stored name", () => {
    expect(findModelByKey(models, "tsp 15 - 450")).toEqual({ id: "m2", name: "TSP15-450" });
    expect(findModelByKey(models, "BR-7-100")).toEqual({ id: "m1", name: "BR7-100" });
  });

  it("gives null when no model has that key", () => {
    expect(findModelByKey(models, "Speedy4510")).toBeNull();
    expect(findModelByKey([], "TSP15-450")).toBeNull();
  });
});

describe("buildBleacherModelsQuery", () => {
  it("reads id and name of every model, from A to Z with case ignored", () => {
    const compiled = buildBleacherModelsQuery();
    expect(compiled.sql).toContain('from "BleacherModels"');
    expect(compiled.sql).toContain('"id"');
    expect(compiled.sql).toContain('"name"');
    expect(compiled.sql).toContain('order by lower("name")');
  });
});

describe("addBleacherModel", () => {
  it("writes one row with the trimmed name and returns it", async () => {
    const added = await addBleacherModel("  TSP15-450  ");

    const inserts = executed.filter((q) => q.sql.startsWith('insert into "BleacherModels"'));
    expect(inserts).toHaveLength(1);
    expect(inserts[0].parameters).toContain("TSP15-450");
    expect(inserts[0].parameters).not.toContain("  TSP15-450  ");
    expect(added.name).toBe("TSP15-450");
    expect(added.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(inserts[0].parameters).toContain(added.id);
  });

  it("keeps inner spaces and case as typed", async () => {
    const added = await addBleacherModel("7 row, 120 seats");
    expect(added.name).toBe("7 row, 120 seats");
  });

  it("refuses a name whose key is already in the list and writes nothing", async () => {
    listedModels = [{ id: "m1", name: "BR7-100" }];

    const attempt = addBleacherModel("br 7 - 100");
    await expect(attempt).rejects.toBeInstanceOf(ModelAlreadyExistsError);
    await expect(attempt).rejects.toMatchObject({ existingName: "BR7-100" });
    expect(executed.filter((q) => q.sql.startsWith("insert"))).toHaveLength(0);
  });

  it("refuses an empty or blank name before reading anything", async () => {
    await expect(addBleacherModel("")).rejects.toBeInstanceOf(EmptyModelNameError);
    await expect(addBleacherModel("   ")).rejects.toBeInstanceOf(EmptyModelNameError);
    expect(executed).toHaveLength(0);
  });

  it("adds a name that only looks like another: SPEEDY 45 beside Speedy4510", async () => {
    listedModels = [{ id: "m1", name: "Speedy4510" }];
    const added = await addBleacherModel("SPEEDY 45");
    expect(added.name).toBe("SPEEDY 45");
    expect(executed.filter((q) => q.sql.startsWith('insert into "BleacherModels"'))).toHaveLength(
      1,
    );
  });
});

describe("addModelMessage", () => {
  it("names the stored model when the name is already in the list", () => {
    expect(addModelMessage(new ModelAlreadyExistsError("BR7-100"))).toBe(
      'Already in the list as "BR7-100"',
    );
  });

  it("asks for a name when it is empty", () => {
    expect(addModelMessage(new EmptyModelNameError())).toBe("Enter a model name");
  });

  it("says the model could not be added for any other error", () => {
    expect(addModelMessage(new Error("boom"))).toBe("Could not add the model. Try again.");
  });
});
