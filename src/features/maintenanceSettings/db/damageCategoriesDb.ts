import { sql } from "kysely";
import { db } from "@/components/providers/SystemProvider";
import { typedExecute } from "@/lib/powersync/typedQuery";

// Local-first: every write goes to the local PowerSync database and is uploaded from there. The
// database lets only an administrator and a maintainer add or change a category, and has no delete
// policy at all — a category is switched off with `is_active`, so the rows already on damage reports
// and repair lines keep pointing at it (docs/specs/maintenance-01-database-schema.md §3).

/**
 * Every category, the inactive ones too; the table puts them in order itself. `is_used` is 1 when a
 * damage report category or a repair line refers to the category, and 0 when nothing does: the page
 * then locks its name. A deleted repair line still refers to it, so no `deleted` filter. Both
 * tables are synced in full to an administrator and a maintainer, the only roles that open the page.
 */
export function buildDamageCategoriesQuery() {
  return db
    .selectFrom("DamageCategories as c")
    .select((eb) => [
      "c.id as id",
      "c.name as name",
      "c.is_active as is_active",
      sql<number>`${eb.exists(
        eb
          .selectFrom("DamageReportCategories as r")
          .select("r.id")
          .whereRef("r.damage_category_uuid", "=", "c.id"),
      )} or ${eb.exists(
        eb
          .selectFrom("MaintenanceLineItems as l")
          .select("l.id")
          .whereRef("l.damage_category_uuid", "=", "c.id"),
      )}`.as("is_used"),
    ])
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
