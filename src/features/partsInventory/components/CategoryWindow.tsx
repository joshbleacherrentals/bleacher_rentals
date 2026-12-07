"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createErrorToast } from "@/components/toasts/ErrorToast";
import { createSuccessToast } from "@/components/toasts/SuccessToast";
import { cn } from "@/lib/utils";
import { createCategory, renameCategory } from "../db/categoriesDb";
import { checkCategoryName } from "../utils/partForm";
import type { CategoryOption } from "../utils/partRows";

/** Create opens with the text typed in the list's search; Edit opens with the stored name. */
export type CategoryWindowMode =
  | { kind: "create"; initialName: string }
  | { kind: "edit"; category: CategoryOption };

export function categoryWindowTitle(mode: CategoryWindowMode): string {
  return mode.kind === "edit" ? "Edit Category" : "Create Category";
}

export function categoryWindowSaveLabel(mode: CategoryWindowMode): string {
  return mode.kind === "edit" ? "Save Changes" : "Add Category";
}

type BodyProps = {
  mode: CategoryWindowMode;
  name: string;
  onNameChange: (name: string) => void;
  error: string | null;
  saving: boolean;
  onCancel: () => void;
  onSubmit: (event: React.FormEvent) => void;
};

/**
 * What is inside the window (docs/specs/parts-inventory-page.md §3.6): one field, Name, and Cancel
 * and Save. Nothing else: no delete and no Active switch (D2). Drawn apart from the Dialog around
 * it, so a test can render it without a browser.
 */
export function CategoryWindowBody({
  mode,
  name,
  onNameChange,
  error,
  saving,
  onCancel,
  onSubmit,
}: BodyProps) {
  return (
    <form
      onSubmit={(event) => {
        // The window sits inside the part window's <form> in the React tree (the portal only moves
        // the DOM), so without this the submit would also save the part.
        event.stopPropagation();
        onSubmit(event);
      }}
      className="mt-2 space-y-4"
    >
      {mode.kind === "edit" && (
        <p className="text-xs text-gray-500">
          This renames the category for every part that uses it.
        </p>
      )}
      <div>
        <label
          htmlFor="part-category-name"
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Name *
        </label>
        <input
          id="part-category-name"
          type="text"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="Jacks"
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
          onClick={onCancel}
          className="cursor-pointer rounded-sm border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={name.trim() === "" || saving}
          className="cursor-pointer rounded-sm bg-darkBlue px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:bg-lightBlue disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving..." : categoryWindowSaveLabel(mode)}
        </button>
      </div>
    </form>
  );
}

type Props = {
  open: boolean;
  onClose: () => void;
  mode: CategoryWindowMode;
  /** Every stored category, switched off or not: the name is compared with all of them. */
  categories: readonly CategoryOption[];
  /** Fires after the category is written, before the window closes: the picker chooses it. */
  onSaved: (category: CategoryOption) => void;
  /** Raises the window above the part window it is opened from. */
  layerClassName?: string;
};

/**
 * The window of "+ Create Category" and of the pencil beside the Category field. The name is
 * checked first (`checkCategoryName`); a refused name writes nothing, so a repeat never reaches the
 * upload queue, where the server would reject it as a duplicate.
 */
export function CategoryWindow({
  open,
  onClose,
  mode,
  categories,
  onSaved,
  layerClassName,
}: Props) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Every opening starts from the text of its mode, with no old message.
  useEffect(() => {
    if (!open) return;
    setName(mode.kind === "edit" ? mode.category.name : mode.initialName);
    setError(null);
  }, [open, mode]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const editingId = mode.kind === "edit" ? mode.category.id : null;
    const check = checkCategoryName(name, categories, editingId);
    if (!check.ok) {
      setError(check.message);
      return;
    }
    setSaving(true);
    try {
      let saved: CategoryOption;
      if (mode.kind === "edit") {
        await renameCategory(mode.category.id, check.value);
        saved = { ...mode.category, name: check.value };
      } else {
        const id = await createCategory(check.value);
        saved = { id, name: check.value, isActive: true };
      }
      createSuccessToast([mode.kind === "edit" ? "Category updated." : "Category added."]);
      onSaved(saved);
      onClose();
    } catch (e) {
      createErrorToast(["Failed to save the category.", String(e)]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && !saving && onClose()}>
      <DialogContent
        className={cn("sm:max-w-md", layerClassName)}
        overlayClassName={layerClassName}
      >
        <DialogHeader>
          <DialogTitle>{categoryWindowTitle(mode)}</DialogTitle>
        </DialogHeader>
        <CategoryWindowBody
          mode={mode}
          name={name}
          onNameChange={(next) => {
            setName(next);
            setError(null);
          }}
          error={error}
          saving={saving}
          onCancel={onClose}
          onSubmit={handleSubmit}
        />
      </DialogContent>
    </Dialog>
  );
}
