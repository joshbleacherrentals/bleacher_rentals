import { checkCategoryName, type DamageCategoryRow } from "../utils/damageCategories";
import { createDamageCategory, renameDamageCategory } from "./damageCategoriesDb";

export type SaveDamageCategoryResult = { ok: true } | { ok: false; message: string };

/**
 * What the window's Save does: checks the name, then adds the category or renames the one being
 * edited. Nothing is written when the name is refused, so a repeat never reaches the upload queue
 * (the server would reject it with a unique violation, and the connector would discard it).
 */
export async function saveDamageCategory(params: {
  name: string;
  /** The category being edited; null when adding a new one. */
  editingId: string | null;
  /** Every stored category, active or not: a name is compared with all of them. */
  categories: readonly DamageCategoryRow[];
}): Promise<SaveDamageCategoryResult> {
  const check = checkCategoryName(params.name, params.categories, params.editingId);
  if (!check.ok) return { ok: false, message: check.message };

  if (params.editingId) {
    await renameDamageCategory(params.editingId, check.name);
  } else {
    await createDamageCategory(check.name);
  }
  return { ok: true };
}
