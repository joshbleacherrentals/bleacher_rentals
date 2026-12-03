import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  Kysely,
  DummyDriver,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
  type CompiledQuery,
} from "kysely";

// A real Kysely instance that compiles to SQLite SQL but never connects.
const testDb = new Kysely<any>({
  dialect: {
    createAdapter: () => new SqliteAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (d) => new SqliteIntrospector(d),
    createQueryCompiler: () => new SqliteQueryCompiler(),
  },
});

const executed: CompiledQuery[] = [];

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
}));

import {
  buildDamageCategoriesQuery,
  createDamageCategory,
  renameDamageCategory,
  setDamageCategoryActive,
} from "./damageCategoriesDb";
import { saveDamageCategory } from "./saveDamageCategory";

beforeEach(() => {
  executed.length = 0;
});

describe("buildDamageCategoriesQuery", () => {
  it("reads every category, the inactive ones too", () => {
    const { sql, parameters } = buildDamageCategoriesQuery();
    expect(sql).toBe(
      'select "id" as "id", "name" as "name", "is_active" as "is_active" from "DamageCategories"',
    );
    expect(parameters).toEqual([]);
  });
});

describe("createDamageCategory", () => {
  it("inserts an active category with a new id", async () => {
    const id = await createDamageCategory("Springs");
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(executed).toHaveLength(1);
    expect(executed[0].sql).toBe(
      'insert into "DamageCategories" ("id", "name", "is_active", "created_at") values (?, ?, ?, ?)',
    );
    const [paramId, name, isActive, createdAt] = executed[0].parameters;
    expect(paramId).toBe(id);
    expect(name).toBe("Springs");
    expect(isActive).toBe(1);
    expect(Number.isNaN(Date.parse(String(createdAt)))).toBe(false);
  });
});

describe("renameDamageCategory", () => {
  it("updates only the name of that row", async () => {
    await renameDamageCategory("abc", "Springs");
    expect(executed).toHaveLength(1);
    expect(executed[0].sql).toBe('update "DamageCategories" set "name" = ? where "id" = ?');
    expect(executed[0].parameters).toEqual(["Springs", "abc"]);
  });
});

describe("setDamageCategoryActive", () => {
  it("writes 0 to deactivate and 1 to reactivate, never deleting the row", async () => {
    await setDamageCategoryActive("abc", false);
    await setDamageCategoryActive("abc", true);
    expect(executed.map((q) => q.sql)).toEqual([
      'update "DamageCategories" set "is_active" = ? where "id" = ?',
      'update "DamageCategories" set "is_active" = ? where "id" = ?',
    ]);
    expect(executed.map((q) => q.parameters)).toEqual([
      [0, "abc"],
      [1, "abc"],
    ]);
    expect(executed.some((q) => /delete/i.test(q.sql))).toBe(false);
  });
});

describe("saveDamageCategory", () => {
  const categories = [
    { id: "1", name: "Tires", is_active: 1 },
    { id: "2", name: "Wiring", is_active: 0 },
  ];

  it("creates a new category with the trimmed name", async () => {
    const result = await saveDamageCategory({ name: "  Springs ", editingId: null, categories });
    expect(result).toEqual({ ok: true });
    expect(executed).toHaveLength(1);
    expect(executed[0].sql).toContain('insert into "DamageCategories"');
    expect(executed[0].parameters[1]).toBe("Springs");
  });

  it("renames the category being edited", async () => {
    const result = await saveDamageCategory({ name: "tires ", editingId: "1", categories });
    expect(result).toEqual({ ok: true });
    expect(executed).toHaveLength(1);
    expect(executed[0].sql).toContain('update "DamageCategories" set "name"');
    expect(executed[0].parameters).toEqual(["tires", "1"]);
  });

  it("writes nothing and says why when the name is empty or already taken", async () => {
    const empty = await saveDamageCategory({ name: "  ", editingId: null, categories });
    const taken = await saveDamageCategory({ name: "WIRING", editingId: null, categories });
    const takenOnEdit = await saveDamageCategory({ name: "tires", editingId: "2", categories });
    expect(empty).toEqual({ ok: false, message: "Enter a name." });
    expect(taken).toEqual({
      ok: false,
      message: '"Wiring" already exists but is inactive. Reactivate it instead.',
    });
    expect(takenOnEdit).toEqual({ ok: false, message: '"Tires" already exists.' });
    expect(executed).toHaveLength(0);
  });
});
