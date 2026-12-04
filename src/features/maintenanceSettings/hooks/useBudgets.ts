"use client";

import { useMemo } from "react";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { buildBudgetsQuery } from "../db/maintenanceBudgetsDb";
import { sortBudgets, type BudgetRow } from "../utils/maintenanceBudgets";

/**
 * Reactive, local-first list of every maintenance budget in table order (newer years first, USD
 * before CAD). It updates by itself when the local database changes, so a save needs no refetch.
 */
export function useBudgets(): { budgets: BudgetRow[]; isLoading: boolean } {
  // Compiled in the hook, not at import: the database wrapper is built when the app starts.
  const compiled = useMemo(() => buildBudgetsQuery(), []);
  const { data, isLoading } = useTypedQuery(compiled, expect<BudgetRow>());
  const budgets = useMemo(() => sortBudgets(data ?? []), [data]);
  return { budgets, isLoading };
}
