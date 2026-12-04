import {
  checkCategoryName,
  isDamageCategoryInUse,
  renameBlockedMessage,
  type DamageCategoryListRow,
} from "../utils/damageCategories";
import { createDamageCategory, renameDamageCategory } from "./damageCategoriesDb";

export type SaveDamageCategoryResult = { ok: true } | { ok: false; message: string };

/**
 * What the window's Save does: checks the name, then adds the category or renames the one being
 * edited. Nothing is written when the name is refused, so a repeat never reaches the upload queue
 * (the server would reject it with a unique violation, and the connector would discard it).
 *
 * A category that a damage report or a repair line refers to cannot be renamed. That is decided
 * from `categories`, the live list, not from the row the window opened with, so a category that
 * became used while the window was open is refused too. The database refuses the same rename with
 * a trigger (`damage_category_name_lock`); this check comes first so the user gets a message at once
 * and nothing reaches the upload queue.
 */
export async function saveDamageCategory(params: {
  name: string;
  /** The category being edited; null when adding a new one. */
  editingId: string | null;
  /** Every stored category, active or not: a name is compared with all of them. */
  categories: readonly DamageCategoryListRow[];
}): Promise<SaveDamageCategoryResult> {
  if (params.editingId) {
    const stored = params.categories.find((c) => c.id === params.editingId);
    if (stored && isDamageCategoryInUse(stored)) {
      return { ok: false, message: renameBlockedMessage(stored.name) };
    }
  }

  const check = checkCategoryName(params.name, params.categories, params.editingId);
  if (!check.ok) return { ok: false, message: check.message };

  if (params.editingId) {
    await renameDamageCategory(params.editingId, check.name);
  } else {
    await createDamageCategory(check.name);
  }
  return { ok: true };
}
