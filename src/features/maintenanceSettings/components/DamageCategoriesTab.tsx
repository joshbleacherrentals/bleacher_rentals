"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { createErrorToast } from "@/components/toasts/ErrorToast";
import { createSuccessToast } from "@/components/toasts/SuccessToast";
import { PrimaryButton } from "@/components/PrimaryButton";
import { setDamageCategoryActive } from "../db/damageCategoriesDb";
import { useDamageCategories } from "../hooks/useDamageCategories";
import {
  canRenameDamageCategory,
  isDamageCategoryActive,
  RENAME_BLOCKED_HINT,
  type DamageCategoryListRow,
} from "../utils/damageCategories";
import { DamageCategoryModal } from "./DamageCategoryModal";

/**
 * The first tab of Maintenance Settings: the damage categories that damage reports and repair lines
 * are sorted into. An administrator and a maintainer add, rename, deactivate and reactivate them.
 * A category is never deleted: an inactive one is no longer offered for new reports and repairs,
 * and the ones that already have it keep it. The name of a category that a damage report or a
 * repair line refers to cannot be changed: its Edit button is disabled here, and the database
 * refuses the rename too.
 */
export function DamageCategoriesTab() {
  const { categories, isLoading } = useDamageCategories();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DamageCategoryListRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const openAdd = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (category: DamageCategoryListRow) => {
    setEditing(category);
    setModalOpen(true);
  };

  const setActive = async (category: DamageCategoryListRow, active: boolean) => {
    setBusyId(category.id);
    try {
      await setDamageCategoryActive(category.id, active);
      createSuccessToast([`"${category.name}" ${active ? "reactivated" : "deactivated"}.`]);
    } catch (e) {
      createErrorToast([
        `Failed to ${active ? "reactivate" : "deactivate"} the category.`,
        String(e),
      ]);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section>
      <div className="mb-4 flex items-center justify-between gap-4">
        <p className="text-sm text-gray-500">
          The categories a damage report or a repair line is sorted into. A category you deactivate
          is no longer offered for new ones; the ones that already have it keep it. The name of a
          category that damage reports or repairs refer to cannot be changed.
        </p>
        <PrimaryButton type="button" onClick={openAdd} className="shrink-0">
          + Add Category
        </PrimaryButton>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <p className="text-gray-500">Loading damage categories...</p>
        </div>
      ) : categories.length === 0 ? (
        <div className="flex items-center justify-center py-12">
          <p className="text-gray-400">No damage categories yet.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                  Name
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                  Status
                </th>
                <th className="w-48 px-4 py-3 text-right text-xs font-medium uppercase text-gray-500">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {categories.map((category) => {
                const active = isDamageCategoryActive(category);
                const canRename = canRenameDamageCategory(category);
                return (
                  <tr
                    key={category.id}
                    className={active ? "hover:bg-gray-50" : "bg-gray-50/50 text-gray-500"}
                  >
                    <td className="px-4 py-3 text-sm font-medium">{category.name}</td>
                    <td className="px-4 py-3 text-sm">
                      {active ? (
                        <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                          Active
                        </span>
                      ) : (
                        <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-600">
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-3">
                        <span
                          className="inline-flex"
                          title={canRename ? undefined : RENAME_BLOCKED_HINT}
                        >
                          <button
                            type="button"
                            onClick={() => openEdit(category)}
                            disabled={!canRename}
                            aria-label={`Edit ${category.name}`}
                            title={canRename ? "Edit" : RENAME_BLOCKED_HINT}
                            className="cursor-pointer text-gray-400 transition hover:text-darkBlue disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-gray-400"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        </span>
                        <button
                          type="button"
                          onClick={() => setActive(category, !active)}
                          disabled={busyId === category.id}
                          className={
                            active
                              ? "cursor-pointer rounded-md border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                              : "cursor-pointer rounded-md border border-green-300 bg-white px-2 py-1 text-xs font-medium text-green-700 transition hover:bg-green-50 disabled:cursor-not-allowed disabled:opacity-50"
                          }
                        >
                          {active ? "Deactivate" : "Reactivate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <DamageCategoryModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editing={editing}
        categories={categories}
      />
    </section>
  );
}
