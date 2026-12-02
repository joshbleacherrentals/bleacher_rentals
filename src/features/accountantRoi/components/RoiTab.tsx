"use client";

import { useCallback, useMemo, useState } from "react";
import { DateTime } from "luxon";
import { useRegisterCsvExport } from "@/components/csvExport/CsvExport";
import { AuditRangeControls } from "@/features/accountantAudit/components/AuditRangeControls";
import { KPI_TIMEZONE } from "@/features/accountantKpi/utils/collectionDays";
import { useRoiData } from "../hooks/useRoiData";
import { useRoiRange } from "../hooks/useRoiRange";
import type { RoiRowNumbers } from "../utils/roiNumbers";
import type { RoiBreakdownKind } from "../utils/roiBreakdown";
import { buildRoiCsv } from "../utils/roiCsv";
import {
  DEFAULT_ROI_SORT,
  nextRoiSort,
  sortRoiRows,
  type RoiSort,
  type RoiSortKey,
} from "../utils/roiSort";
import { RoiBreakdownModal } from "./RoiBreakdownModal";
import { RoiTable } from "./RoiTable";

// The texts of the (i) are in spec §3 and live beside the table that draws them (RoiTable.tsx);
// they are exported from here too, where the spec has them.
export { COSTS_HINT, MARGIN_HINT, PROFIT_HINT, REVENUE_HINT, ROI_HINT } from "./RoiTable";

/** D20, D22: the line under the range row when an amount was converted with the fixed rate. */
export function rateNote(count: number): string {
  const amounts = count === 1 ? "1 amount in CAD was" : `${count} amounts in CAD were`;
  return `${amounts} converted at the fixed rate 1 USD = 1.37 CAD because the exchange rates are not available.`;
}

/** The modal that is open: which bleacher, and which number of it (spec 07, §2.5). */
type OpenBreakdown = { bleacherId: string; number: number | null; kind: RoiBreakdownKind };

function Message({ children }: { children: string }) {
  return (
    <div
      role="alert"
      data-testid="roi-message"
      className="rounded-xl border border-gray-200 bg-white py-12 text-center text-sm text-red-600 shadow-sm"
    >
      {children}
    </div>
  );
}

/**
 * The body of the ROI tab: the range row with its caption, the note about the rate, and the table.
 * It reads the range from the URL (`useRoiRange`) and the numbers from the local database
 * (`useRoiData`), keeps the sort in its own state (D25: not in the URL) and registers the CSV with
 * the page's Export to CSV button. While anything loads it shows `Loading...`, never zeros.
 * A click on the Revenue or the Costs of a row opens a modal of that number, which is this tab's
 * state: it is given the data of the numbers, and another tab of the page unmounts it with the rest.
 * docs/specs/accountant-roi-05-tab.md §1 and §2.1 (D13 to D25), and
 * docs/specs/accountant-roi-07-breakdown.md §2.5.
 */
export function RoiTab() {
  const { range, setRange, isInverted } = useRoiRange();

  // The range object is new on every render; the numbers are worked out again only when a date changes.
  const { from, to } = range;
  const stableRange = useMemo(() => ({ from, to }), [from, to]);
  const { numbers, breakdown, isLoading, error } = useRoiData(stableRange);

  // Today as a Toronto day, so that the presets agree with the days of the numbers (§1.1); taken
  // once, so a tab left open past midnight keeps its day until it is reloaded (§5).
  const [today] = useState(() => DateTime.now().setZone(KPI_TIMEZONE));

  const [sort, setSort] = useState<RoiSort>(DEFAULT_ROI_SORT);
  const handleSort = useCallback(
    (key: RoiSortKey) => setSort((current) => nextRoiSort(current, key)),
    [],
  );

  const [open, setOpen] = useState<OpenBreakdown | null>(null);
  const handleOpen = useCallback(
    (row: RoiRowNumbers, kind: RoiBreakdownKind) =>
      setOpen({ bleacherId: row.bleacherId, number: row.bleacherNumber, kind }),
    [],
  );
  const handleClose = useCallback(() => setOpen(null), []);

  const rows = numbers?.rows;
  const sortedRows = useMemo(() => (rows ? sortRoiRows(rows, sort) : []), [rows, sort]);

  // What Export to CSV in the page header downloads while this tab is open: the rows as shown.
  const getCsv = useCallback(() => buildRoiCsv(sortedRows), [sortedRows]);
  useRegisterCsvExport(
    "roi",
    getCsv,
    isInverted || isLoading || !!error || sortedRows.length === 0,
  );

  let body;
  if (isInverted) {
    body = <Message>The start date is after the end date.</Message>;
  } else if (error) {
    body = <Message>Could not load the ROI.</Message>;
  } else if (isLoading || !numbers) {
    body = (
      <div
        data-testid="roi-loading"
        className="rounded-xl border border-gray-200 bg-white py-12 text-center text-sm text-gray-500 shadow-sm"
      >
        Loading...
      </div>
    );
  } else {
    body = <RoiTable rows={sortedRows} sort={sort} onSort={handleSort} onOpen={handleOpen} />;
  }

  const fallbackCount = !isInverted && !error && !isLoading ? (numbers?.fallbackCount ?? 0) : 0;

  return (
    <div data-testid="roi-tab" className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AuditRangeControls range={range} onChange={setRange} today={today} />
        <div data-testid="roi-currency-caption" className="text-xs text-gray-500">
          All amounts are in USD.
        </div>
      </div>
      {fallbackCount > 0 && (
        <p data-testid="roi-note" className="mt-3 text-xs text-gray-500">
          {rateNote(fallbackCount)}
        </p>
      )}
      <div className="mt-4">{body}</div>
      {open && (
        <RoiBreakdownModal
          bleacher={{ id: open.bleacherId, number: open.number }}
          kind={open.kind}
          inputs={breakdown}
          onClose={handleClose}
        />
      )}
    </div>
  );
}
