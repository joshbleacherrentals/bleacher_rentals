"use client";

import { useMemo } from "react";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { buildAuditWeeksQuery } from "../db/auditWeeks";
import type { AuditDriverRow } from "../utils/auditDriverRows";
import { isRangeInverted, type AuditRange } from "../utils/auditRange";
import { foldAuditWeeks, type AuditWeekResultRow } from "../utils/auditWeeks";

/**
 * Every driver with at least one week in the range, each with the sums of its whole weeks and the
 * weeks themselves (newest first), not sorted (spec 05 R23). One local watcher (R16).
 * An inverted range (From after To) shows no rows and is never loading or failed (R9): the hook
 * still calls the query, since a hook cannot be skipped, but its SQL matches nothing and its
 * result is not read.
 * docs/specs/accountant-audit-06-weeks-under-driver.md §2.3.
 */
export function useAuditWeeks(range: AuditRange): {
  rows: AuditDriverRow[];
  isLoading: boolean;
  error: Error | undefined;
} {
  const { from, to } = range;
  const inverted = isRangeInverted(range);
  const compiled = useMemo(() => buildAuditWeeksQuery({ from, to }).compile(), [from, to]);
  const { data, isLoading, error } = useTypedQuery(compiled, expect<AuditWeekResultRow>());
  const rows = useMemo(() => (inverted ? [] : foldAuditWeeks(data ?? [])), [inverted, data]);
  return {
    rows,
    isLoading: inverted ? false : isLoading,
    error: inverted ? undefined : error,
  };
}
