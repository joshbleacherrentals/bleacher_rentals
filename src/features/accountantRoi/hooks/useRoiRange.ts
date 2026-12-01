"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { isRangeInverted, type AuditRange } from "@/features/accountantAudit/utils/auditRange";
import { ROI_OPENING_RANGE, parseRoiRange, withRoiRange } from "../utils/roiRange";

/**
 * The date range of the ROI tab, kept in the URL as `roifrom` and `roito`. Reads it, writes the
 * opening range (All time) once when the URL has neither parameter, and writes every change by
 * `router.replace` (no history step). The same as `useKpiRange`, for the tab's own parameters.
 * docs/specs/accountant-roi-05-tab.md §1.1 and §2.1 (D19).
 */
export function useRoiRange(): {
  range: AuditRange;
  setRange: (next: AuditRange) => void;
  isInverted: boolean;
} {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const { range: urlRange, hasRangeParams } = parseRoiRange(searchParams);
  const range = hasRangeParams ? urlRange : ROI_OPENING_RANGE;

  const write = (next: AuditRange) =>
    router.replace(
      `${pathname}?${withRoiRange(new URLSearchParams(searchParams.toString()), next)}`,
      { scroll: false },
    );

  // A URL with neither parameter gets the opening range written in. A parameter that is present
  // but empty is All time and is left alone.
  useEffect(() => {
    if (!hasRangeParams) write(ROI_OPENING_RANGE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasRangeParams]);

  return { range, setRange: write, isInverted: isRangeInverted(range) };
}
