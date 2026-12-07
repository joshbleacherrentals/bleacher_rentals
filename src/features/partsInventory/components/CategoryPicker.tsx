"use client";

import { useState } from "react";
import { EntitySearchSelect } from "@/components/EntitySearchSelect";
import { activeCategories, type CategoryOption } from "../utils/partRows";
import { CategoryWindow, type CategoryWindowMode } from "./CategoryWindow";

type Props = {
  /** The id of the chosen category, or null. */
  value: string | null;
  /** Every stored category, switched off or not. */
  categories: readonly CategoryOption[];
  onChange: (categoryId: string | null) => void;
  /** Raises the category windows above the window this field sits in. */
  layerClassName?: string;
};

/**
 * The Category field of the part window (docs/specs/parts-inventory-page.md §3.6): an
 * `EntitySearchSelect` of categories, the way `ContactPicker` is one of contacts. It offers the
 * active categories, "+ Create Category" at the top of the list, and a pencil on every row and on
 * the chosen card. Create and the pencil open the category window; saving either chooses the
 * category, as editing a contact chooses it.
 */
export function CategoryPicker({ value, categories, onChange, layerClassName }: Props) {
  const [windowOpen, setWindowOpen] = useState(false);
  const [mode, setMode] = useState<CategoryWindowMode>({ kind: "create", initialName: "" });
  // The category just made is not in the reactive list yet when it is chosen: this keeps the card
  // from reading empty until the list updates.
  const [justSaved, setJustSaved] = useState<CategoryOption | null>(null);

  const known =
    justSaved && !categories.some((c) => c.id === justSaved.id)
      ? [...categories, justSaved]
      : categories;
  const selected = known.find((c) => c.id === value) ?? null;

  const openCreate = (query: string) => {
    setMode({ kind: "create", initialName: query });
    setWindowOpen(true);
  };

  const openEdit = (id: string) => {
    const category = known.find((c) => c.id === id);
    if (!category) return;
    setMode({ kind: "edit", category });
    setWindowOpen(true);
  };

  return (
    <>
      <EntitySearchSelect<CategoryOption>
        items={activeCategories(known)}
        selected={selected}
        onSelect={(category) => onChange(category.id)}
        onClear={() => onChange(null)}
        onCreateNew={openCreate}
        onEdit={openEdit}
        renderPrimary={(category) => category.name}
        renderSecondary={() => null}
        getSearchText={(category) => category.name}
        createLabel="+ Create Category"
        emptyLabel="No categories found."
        emptyCardLabel="Select category..."
        placeholder="Search categories..."
      />
      <CategoryWindow
        open={windowOpen}
        onClose={() => setWindowOpen(false)}
        mode={mode}
        categories={known}
        onSaved={(category) => {
          setJustSaved(category);
          onChange(category.id);
        }}
        layerClassName={layerClassName}
      />
    </>
  );
}
