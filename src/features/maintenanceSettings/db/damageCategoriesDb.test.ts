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
  it("reads every category, the inactive ones too, with no filter", () => {
    const { sql, parameters } = buildDamageCategoriesQuery();
    expect(sql).toMatch(
      /^select "c"\."id" as "id", "c"\."name" as "name", "c"\."is_active" as "is_active", /,
    );
    expect(sql).toMatch(/ from "DamageCategories" as "c"$/);
    expect(sql).not.toMatch(/\bwhere\b(?![^()]*\))/); // no WHERE outside the two subqueries
    expect(parameters).toEqual([]);
  });

  it("marks a category used when a damage report category OR a repair line refers to it", () => {
    const { sql } = buildDamageCategoriesQuery();
    const used = sql.slice(sql.indexOf("exists"), sql.indexOf('as "is_used"'));
    expect(sql).toContain('as "is_used"');
    expect(used.match(/exists \(/g)).toHaveLength(2);
    expect(used).toContain(
      'from "DamageReportCategories" as "r" where "r"."damage_category_uuid" = "c"."id"',
    );
    expect(used).toContain(
      'from "MaintenanceLineItems" as "l" where "l"."damage_category_uuid" = "c"."id"',
    );
    expect(used).toMatch(/\) or exists \(/);
  });

  it("counts a deleted repair line too: it still refers to the category", () => {
    const { sql } = buildDamageCategoriesQuery();
    expect(sql).not.toContain('"deleted"');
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
    { id: "1", name: "Tires", is_active: 1, is_used: 0 },
    { id: "2", name: "Wiring", is_active: 0, is_used: 0 },
    { id: "3", name: "Jacks", is_active: 1, is_used: 1 },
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

  it("refuses to rename a category that is in use, and writes nothing", async () => {
    const result = await saveDamageCategory({ name: "Springs", editingId: "3", categories });
    expect(result).toEqual({
      ok: false,
      message:
        '"Jacks" is used by damage reports or repairs, so its name can\'t be changed. Deactivate it and add a new category instead.',
    });
    expect(executed).toHaveLength(0);
  });

  it("refuses even when the name is left as it is, or only its case changes", async () => {
    for (const name of ["Jacks", "jacks", "  Jacks "]) {
      const result = await saveDamageCategory({ name, editingId: "3", categories });
      expect(result.ok, name).toBe(false);
    }
    expect(executed).toHaveLength(0);
  });

  it("goes by the list it is given, so a category that became used while the window was open is refused", async () => {
    const before = [{ id: "1", name: "Tires", is_active: 1, is_used: 0 }];
    const after = [{ id: "1", name: "Tires", is_active: 1, is_used: 1 }];
    expect(
      (await saveDamageCategory({ name: "Tyres", editingId: "1", categories: before })).ok,
    ).toBe(true);
    executed.length = 0;
    expect(
      (await saveDamageCategory({ name: "Tyres", editingId: "1", categories: after })).ok,
    ).toBe(false);
    expect(executed).toHaveLength(0);
  });

  it("still adds a new category whatever the others are used by, and still switches a used one off", async () => {
    const added = await saveDamageCategory({ name: "Springs", editingId: null, categories });
    expect(added).toEqual({ ok: true });
    await setDamageCategoryActive("3", false);
    expect(executed.map((q) => q.sql)).toEqual([
      expect.stringContaining('insert into "DamageCategories"'),
      'update "DamageCategories" set "is_active" = ? where "id" = ?',
    ]);
  });

  it("decides from the list it is given and sends the database only the write itself: the trigger is the second line", async () => {
    await saveDamageCategory({ name: "Springs", editingId: "1", categories });
    expect(executed.every((q) => /^(insert|update) /.test(q.sql))).toBe(true);
  });
});
