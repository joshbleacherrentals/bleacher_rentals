/** A row of `DamageCategories` as the Maintenance Settings tab reads it. */
export type DamageCategoryRow = {
  id: string;
  name: string | null;
  /** 1 or 0; an empty flag counts as active, the same as everywhere else that reads categories. */
  is_active: number | null;
};

export function isDamageCategoryActive(row: Pick<DamageCategoryRow, "is_active">): boolean {
  return row.is_active !== 0;
}

function trimmedName(name: string | null): string {
  return (name ?? "").trim();
}

/**
 * The order of the table: the active categories first, then the inactive ones, each group A to Z
 * without regard to case. A category with no name goes last in its group, and a tie is broken by id
 * so the order never jumps between renders. Returns a new list.
 */
export function sortDamageCategories<T extends DamageCategoryRow>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    const byStatus = Number(!isDamageCategoryActive(a)) - Number(!isDamageCategoryActive(b));
    if (byStatus !== 0) return byStatus;

    const an = trimmedName(a.name);
    const bn = trimmedName(b.name);
    if (an === "" && bn !== "") return 1;
    if (an !== "" && bn === "") return -1;
    const byName = an.localeCompare(bn, "en", { sensitivity: "base" });
    if (byName !== 0) return byName;

    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export type CategoryNameCheck = { ok: true; name: string } | { ok: false; message: string };

/**
 * Whether a name may be saved: not empty after trimming, and not the name of another category,
 * active or not, whatever the case. The database only forbids an exact repeat (`unique(name)`), so
 * "tires" next to "Tires" would pass it; this check is the stricter one. `editingId` is the
 * category being edited, which may keep its own name or change only its case.
 */
export function checkCategoryName(
  raw: string,
  categories: readonly Pick<DamageCategoryRow, "id" | "name" | "is_active">[],
  editingId: string | null,
): CategoryNameCheck {
  const name = raw.trim();
  if (name === "") return { ok: false, message: "Enter a name." };

  const wanted = name.toLowerCase();
  const same = categories.find(
    (c) => c.id !== editingId && trimmedName(c.name).toLowerCase() === wanted,
  );
  if (same) {
    const stored = trimmedName(same.name);
    return {
      ok: false,
      message: isDamageCategoryActive(same)
        ? `"${stored}" already exists.`
        : `"${stored}" already exists but is inactive. Reactivate it instead.`,
    };
  }

  return { ok: true, name };
}
