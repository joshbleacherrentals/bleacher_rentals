import type { RoiRowNumbers } from "./roiNumbers";

/**
 * Sorting of the table of the ROI tab.
 * docs/specs/accountant-roi-05-tab.md §1.3 and §2.1; D14, D15, D24 and D25 of the plan.
 */
export const ROI_SORT_KEYS = ["number", "revenue", "costs", "profit", "roi", "margin"] as const;
export type RoiSortKey = (typeof ROI_SORT_KEYS)[number];
export type RoiSortDirection = "asc" | "desc";
export type RoiSort = { key: RoiSortKey; direction: RoiSortDirection };

/** D14, D25: the table opens on the bleacher number, ascending, and the sort is not in the URL. */
export const DEFAULT_ROI_SORT: RoiSort = { key: "number", direction: "asc" };

/** D24: the bleacher number starts from the smallest, the five numbers from the largest. */
export const FIRST_DIRECTION: Record<RoiSortKey, RoiSortDirection> = {
  number: "asc",
  revenue: "desc",
  costs: "desc",
  profit: "desc",
  roi: "desc",
  margin: "desc",
};

/** A click on the sorted column reverses it; a click on another column selects it (D24). */
export function nextRoiSort(current: RoiSort, clicked: RoiSortKey): RoiSort {
  if (current.key === clicked) {
    return { key: clicked, direction: current.direction === "asc" ? "desc" : "asc" };
  }
  return { key: clicked, direction: FIRST_DIRECTION[clicked] };
}

const VALUE_OF: Record<Exclude<RoiSortKey, "number">, (row: RoiRowNumbers) => number | null> = {
  revenue: (row) => row.revenueCents,
  costs: (row) => row.costsCents,
  profit: (row) => row.profitCents,
  roi: (row) => row.roi,
  margin: (row) => row.margin,
};

/** A `null` (the dash) is smaller than every number (D15). */
function compareValues(a: number | null, b: number | null): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The bleacher number, ascending; a bleacher with no number goes after every number (§5). */
function byBleacherNumber(a: RoiRowNumbers, b: RoiRowNumbers): number {
  const x = a.bleacherNumber;
  const y = b.bleacherNumber;
  if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
  return x - y;
}

const byId = (a: RoiRowNumbers, b: RoiRowNumbers) =>
  a.bleacherId < b.bleacherId ? -1 : a.bleacherId > b.bleacherId ? 1 : 0;

/**
 * A new array, sorted by the key in the direction. Equal rows go by bleacher number ascending,
 * whatever the direction, then by id, so two equal rows never swap places between renders. On the
 * number column a bleacher with no number is last in both directions.
 */
export function sortRoiRows(rows: readonly RoiRowNumbers[], sort: RoiSort): RoiRowNumbers[] {
  const sign = sort.direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (sort.key === "number") {
      // Only the numbers turn with the direction: a missing number stays last either way.
      if (a.bleacherNumber === null || b.bleacherNumber === null) {
        return byBleacherNumber(a, b) || byId(a, b);
      }
      return sign * byBleacherNumber(a, b) || byId(a, b);
    }
    const valueOf = VALUE_OF[sort.key];
    return sign * compareValues(valueOf(a), valueOf(b)) || byBleacherNumber(a, b) || byId(a, b);
  });
}
