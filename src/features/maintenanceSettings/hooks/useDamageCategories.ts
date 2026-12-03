"use client";

import { useMemo } from "react";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { buildDamageCategoriesQuery } from "../db/damageCategoriesDb";
import { sortDamageCategories, type DamageCategoryRow } from "../utils/damageCategories";

/**
 * Reactive, local-first list of every damage category in table order (active first, then inactive,
 * each A to Z). It updates by itself when the local database changes, so a save needs no refetch.
 */
export function useDamageCategories(): { categories: DamageCategoryRow[]; isLoading: boolean } {
  // Compiled in the hook, not at import: the database wrapper is built when the app starts.
  const compiled = useMemo(() => buildDamageCategoriesQuery(), []);
  const { data, isLoading } = useTypedQuery(compiled, expect<DamageCategoryRow>());
  const categories = useMemo(() => sortDamageCategories(data ?? []), [data]);
  return { categories, isLoading };
}
