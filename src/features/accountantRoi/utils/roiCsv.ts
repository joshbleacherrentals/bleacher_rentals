import { buildCsv } from "@/lib/csv";
import { csvDollars, csvPercent } from "./roiFormat";
import type { RoiRowNumbers } from "./roiNumbers";

/**
 * The ROI table as a CSV file: one row for each bleacher, in the order it is given (the sort on the
 * screen), with the values as the screen shows them but with no `$`, no thousands separator and no
 * `%`; a dash on the screen is an empty cell (D18, D23).
 * docs/specs/accountant-roi-05-tab.md §1.5 and §2.1.
 */
export const ROI_CSV_HEADERS = ["Bleacher", "Revenue", "Costs", "Profit", "ROI", "Margin"] as const;

export function buildRoiCsv(rows: readonly RoiRowNumbers[]): string {
  return buildCsv(
    ROI_CSV_HEADERS,
    rows.map((row) => [
      row.bleacherNumber !== null ? String(row.bleacherNumber) : "",
      csvDollars(row.revenueCents),
      csvDollars(row.costsCents),
      csvDollars(row.profitCents),
      csvPercent(row.roi),
      csvPercent(row.margin),
    ]),
  );
}
