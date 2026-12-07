import { db } from "@/components/providers/SystemProvider";
import { typedExecute } from "@/lib/powersync/typedQuery";

// docs/specs/parts-inventory-page.md §4. Local-first, like partsDb. The database lets only an
// administrator and a maintainer add or change a category, and has no delete policy. This page adds
// and renames; it never switches a category off (D2).

/**
 * Every category, the switched-off ones too: the Category list takes the active ones, while the name
 * check and the card of a row that has a switched-off category need all of them.
 */
export function buildCategoriesQuery() {
  return db
    .selectFrom("PartCategories as c")
    .select(["c.id as id", "c.name as name", "c.is_active as is_active"])
    .compile();
}

/** Adds an active category. The name is already trimmed and checked by `checkCategoryName`. */
export async function createCategory(name: string): Promise<string> {
  const id = crypto.randomUUID();
  await typedExecute(
    db
      .insertInto("PartCategories")
      .values({ id, name, is_active: 1, created_at: new Date().toISOString() })
      .compile(),
  );
  return id;
}

/** Renames a category: every part that points at it shows the new name. */
export async function renameCategory(id: string, name: string): Promise<void> {
  await typedExecute(db.updateTable("PartCategories").set({ name }).where("id", "=", id).compile());
}
