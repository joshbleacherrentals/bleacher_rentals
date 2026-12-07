"use client";

import { useMemo } from "react";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { buildCategoriesQuery } from "../db/categoriesDb";
import { buildDriversQuery, buildPartsQuery, buildZonesQuery } from "../db/partsDb";
import {
  toCategoryOption,
  toPartRow,
  type CategoryOption,
  type CategoryQueryRow,
  type DriverOption,
  type PartQueryRow,
  type PartRow,
  type ZoneOption,
} from "../utils/partRows";

// docs/specs/parts-inventory-page.md §4. Reactive and local-first: each list updates by itself when
// the local database changes, so a write needs no refetch. The queries are compiled in the hook, not
// at import: the database wrapper is built when the app starts.

/** Every part that is not deleted, as table rows (not yet ordered or searched). */
export function usePartRows(): { rows: PartRow[]; isLoading: boolean } {
  const compiled = useMemo(() => buildPartsQuery(), []);
  const { data, isLoading } = useTypedQuery(compiled, expect<PartQueryRow>());
  const rows = useMemo(() => (data ?? []).map(toPartRow), [data]);
  return { rows, isLoading };
}

/** Every category, the switched-off ones too (the picker offers the active ones). */
export function usePartCategories(): { categories: CategoryOption[]; isLoading: boolean } {
  const compiled = useMemo(() => buildCategoriesQuery(), []);
  const { data, isLoading } = useTypedQuery(compiled, expect<CategoryQueryRow>());
  const categories = useMemo(() => (data ?? []).map(toCategoryOption), [data]);
  return { categories, isLoading };
}

/** Every zone. */
export function usePartZones(): ZoneOption[] {
  const compiled = useMemo(() => buildZonesQuery(), []);
  const { data } = useTypedQuery(compiled, expect<ZoneOption>());
  return data ?? [];
}

/** The active drivers that have a user. */
export function usePartDrivers(): DriverOption[] {
  const compiled = useMemo(() => buildDriversQuery(), []);
  const { data } = useTypedQuery(compiled, expect<DriverOption>());
  return data ?? [];
}
