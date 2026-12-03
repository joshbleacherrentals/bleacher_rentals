import { db } from "@/components/providers/SystemProvider";
import { typedExecute } from "@/lib/powersync/typedQuery";

// Local-first: every write goes to the local PowerSync database and is uploaded from there. The
// database lets only an administrator and a maintainer add or change a category, and has no delete
// policy at all — a category is switched off with `is_active`, so the rows already on damage reports
// and repair lines keep pointing at it (docs/specs/maintenance-01-database-schema.md §3).

/** Every category, the inactive ones too; the table puts them in order itself. */
export function buildDamageCategoriesQuery() {
  return db
    .selectFrom("DamageCategories")
    .select(["id as id", "name as name", "is_active as is_active"])
    .compile();
}

/** Adds an active category. The name is already trimmed and checked by `saveDamageCategory`. */
export async function createDamageCategory(name: string): Promise<string> {
  const id = crypto.randomUUID();
  await typedExecute(
    db
      .insertInto("DamageCategories")
      .values({ id, name, is_active: 1, created_at: new Date().toISOString() })
      .compile(),
  );
  return id;
}

export async function renameDamageCategory(id: string, name: string): Promise<void> {
  await typedExecute(
    db.updateTable("DamageCategories").set({ name }).where("id", "=", id).compile(),
  );
}

/** Switches a category off (false) or back on (true). The row is never deleted. */
export async function setDamageCategoryActive(id: string, active: boolean): Promise<void> {
  await typedExecute(
    db
      .updateTable("DamageCategories")
      .set({ is_active: active ? 1 : 0 })
      .where("id", "=", id)
      .compile(),
  );
}
