"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createErrorToast } from "@/components/toasts/ErrorToast";
import { createSuccessToast } from "@/components/toasts/SuccessToast";
import { saveDamageCategory } from "../db/saveDamageCategory";
import type { DamageCategoryListRow } from "../utils/damageCategories";

type Props = {
  open: boolean;
  onClose: () => void;
  /** The category being edited; null opens the window to add a new one. */
  editing: DamageCategoryListRow | null;
  /** Every stored category, active or not: the name is compared with all of them. */
  categories: readonly DamageCategoryListRow[];
};

/** The window to add a damage category or rename one. A category has only a name. */
export function DamageCategoryModal({ open, onClose, editing, categories }: Props) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Every opening starts from the stored name (or empty), with no old message.
  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? "");
    setError(null);
  }, [open, editing]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const result = await saveDamageCategory({
        name,
        editingId: editing?.id ?? null,
        categories,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      createSuccessToast([editing ? "Damage category updated." : "Damage category added."]);
      onClose();
    } catch (e) {
      createErrorToast(["Failed to save the damage category.", String(e)]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit Damage Category" : "Add Damage Category"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-2 space-y-4">
          <div>
            <label
              htmlFor="damage-category-name"
              className="mb-1 block text-sm font-medium text-gray-700"
            >
              Name *
            </label>
            <input
              id="damage-category-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder="Springs"
              autoFocus
              aria-invalid={error ? true : undefined}
              className="h-[40px] w-full rounded border px-3 text-sm"
            />
            {error && (
              <p role="alert" className="mt-1 text-xs text-red-600">
                {error}
              </p>
            )}
          </div>

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-sm border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={name.trim() === "" || saving}
              className="cursor-pointer rounded-sm bg-darkBlue px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:bg-lightBlue disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving..." : editing ? "Save Changes" : "Add Category"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
