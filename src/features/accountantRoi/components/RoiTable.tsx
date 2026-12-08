"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { InfoTooltip } from "@/components/InfoTooltip";
import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import type { RoiBreakdownKind } from "../utils/roiBreakdown";
import { DASH, formatDollars, formatPercent } from "../utils/roiFormat";
import type { RoiRowNumbers } from "../utils/roiNumbers";
import type { RoiSort, RoiSortKey } from "../utils/roiSort";

/**
 * The texts of the (i) next to the headings (D17): docs/specs/accountant-roi-05-tab.md §3, and the
 * Revenue text as docs/specs/accountant-roi-06-events-without-lines.md §2.4 words it. They are
 * kept beside the table that draws them, and RoiTab re-exports them, so the table needs nothing from
 * the tab that holds it.
 */
export const REVENUE_HINT =
  "What the bookings are expected to bring, counted in full on the day each booking starts. Every booking that is booked or has unsigned changes counts, whether it has been paid or not; payments are not used. Each bleacher of a booking earns the price of its type after the discount, without tax. A booking with no line items has no prices: its contract amount without tax is shared equally over all the bleachers attached to it, deleted ones included.";

export const COSTS_HINT =
  "Completed work trackers of the bleacher by the day of the trip (the driver's pay, or worked out from the driver's rate and the distance or drive time when the tracker has none), repairs by their start date, and GPS: $120 a year for each bleacher with a GPS tracker, for the days of the range up to today.";

export const PROFIT_HINT = "Revenue minus Costs.";

export const ROI_HINT = "Profit divided by Costs, in percent. A dash when Costs are 0.";

export const MARGIN_HINT = "Profit divided by Revenue, in percent. A dash when Revenue is 0.";

export type RoiTableProps = {
  rows: RoiRowNumbers[]; // already sorted
  sort: RoiSort;
  onSort: (key: RoiSortKey) => void;
  /** A click on the Revenue or the Costs of a row: the tab opens the modal of that number (D32). */
  onOpen: (row: RoiRowNumbers, kind: RoiBreakdownKind) => void;
  /** The shown currency: the amounts are written with `$` in USD and `C$` in CAD (D52). */
  currency: Currency;
};

type Align = "left" | "right";

/** The numbers sit on the right edge of their column, so the digits line up row under row. */
const COLUMNS: { key: RoiSortKey; label: string; align: Align; hint?: string }[] = [
  { key: "number", label: "Bleacher", align: "left" },
  { key: "revenue", label: "Revenue", align: "right", hint: REVENUE_HINT },
  { key: "costs", label: "Costs", align: "right", hint: COSTS_HINT },
  { key: "profit", label: "Profit", align: "right", hint: PROFIT_HINT },
  { key: "roi", label: "ROI", align: "right", hint: ROI_HINT },
  { key: "margin", label: "Margin", align: "right", hint: MARGIN_HINT },
];

const HEADER_CELL = "px-5 py-3 text-xs font-semibold uppercase tracking-wider";

/** The cell of a number: right-aligned, never wrapped, digits of one width. */
const NUMBER_CELL = "whitespace-nowrap px-5 py-3.5 text-right text-sm tabular-nums";

/**
 * The number of a cell that opens a modal (D32): the text the cell has always had, drawn like a link.
 * It has no colour of its own, so it keeps the one of its column, and it is darker on hover.
 */
const OPEN_BUTTON =
  "cursor-pointer underline decoration-dotted underline-offset-4 hover:text-gray-900";

function OpenButton({
  testId,
  onClick,
  children,
}: {
  testId: string;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-haspopup="dialog"
      onClick={onClick}
      className={OPEN_BUTTON}
    >
      {children}
    </button>
  );
}

/** The column the rows are sorted by reads darker than the rest, so the order is easy to follow. */
function tone(sort: RoiSort, key: RoiSortKey): string {
  return sort.key === key ? "font-semibold text-darkBlue" : "text-gray-600";
}

/**
 * A header: a button in the `<th>`, `aria-sort` and an arrow, as the Audit drivers table. The (i)
 * sits next to the button, outside it, so a click on it does not sort.
 */
function SortHeader({
  label,
  sortKey,
  sort,
  align,
  hint,
  onSort,
}: {
  label: string;
  sortKey: RoiSortKey;
  sort: RoiSort;
  align: Align;
  hint?: string;
  onSort: (key: RoiSortKey) => void;
}) {
  const active = sort.key === sortKey;
  const ariaSort = !active ? "none" : sort.direction === "asc" ? "ascending" : "descending";
  const Icon = !active ? ArrowUpDown : sort.direction === "asc" ? ArrowUp : ArrowDown;
  const right = align === "right";
  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={`${HEADER_CELL} ${right ? "text-right" : "text-left"}`}
    >
      {/* Reversed on the right, so the label ends on the same edge as the numbers below it. */}
      <div className={`inline-flex items-center gap-1.5 ${right ? "flex-row-reverse" : ""}`}>
        <button
          type="button"
          data-testid={`roi-sort-${sortKey}`}
          onClick={() => onSort(sortKey)}
          className={`inline-flex cursor-pointer items-center gap-1 uppercase tracking-wider hover:text-gray-800 ${
            right ? "flex-row-reverse" : ""
          } ${active ? "text-darkBlue" : "text-gray-500"}`}
        >
          <span>{label}</span>
          <Icon className={`size-3 ${active ? "" : "opacity-45"}`} aria-hidden="true" />
        </button>
        {hint && <InfoTooltip content={hint} label={`About ${label}`} />}
      </div>
    </th>
  );
}

/**
 * The table of the ROI tab: a card with a header row of six columns and one row for each live
 * bleacher, in the order it is given (the tab sorts). Money in whole dollars, ROI and margin with two
 * decimals, a dash where there is no number; no row link, no totals row, no pager (D13 to D17). The
 * Revenue and the Costs of every row, a $0 too, are buttons that open a modal (spec 07, D32, D42).
 * docs/specs/accountant-roi-05-tab.md §1.2, §1.3 and §2.1, and
 * docs/specs/accountant-roi-07-breakdown.md §2.4.
 */
export function RoiTable({ rows, sort, onSort, onOpen, currency }: RoiTableProps) {
  return (
    <div
      data-testid="roi-table"
      className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
    >
      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50">
              {COLUMNS.map((c) => (
                <SortHeader
                  key={c.key}
                  label={c.label}
                  sortKey={c.key}
                  sort={sort}
                  align={c.align}
                  hint={c.hint}
                  onSort={onSort}
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.bleacherId}
                data-testid="roi-row"
                data-bleacher-number={row.bleacherNumber ?? undefined}
                className="border-b border-gray-100 last:border-b-0"
              >
                <td className={`whitespace-nowrap px-5 py-3.5 text-sm ${tone(sort, "number")}`}>
                  {row.bleacherNumber ?? DASH}
                </td>
                <td className={`${NUMBER_CELL} ${tone(sort, "revenue")}`}>
                  <OpenButton testId="roi-open-revenue" onClick={() => onOpen(row, "revenue")}>
                    {formatDollars(row.revenueCents, currency)}
                  </OpenButton>
                </td>
                <td className={`${NUMBER_CELL} ${tone(sort, "costs")}`}>
                  <OpenButton testId="roi-open-costs" onClick={() => onOpen(row, "costs")}>
                    {formatDollars(row.costsCents, currency)}
                  </OpenButton>
                </td>
                <td className={`${NUMBER_CELL} ${tone(sort, "profit")}`}>
                  {formatDollars(row.profitCents, currency)}
                </td>
                <td className={`${NUMBER_CELL} ${tone(sort, "roi")}`}>{formatPercent(row.roi)}</td>
                <td className={`${NUMBER_CELL} ${tone(sort, "margin")}`}>
                  {formatPercent(row.margin)}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={COLUMNS.length}
                  data-testid="roi-empty"
                  className="px-5 py-12 text-center text-gray-400"
                >
                  No bleachers.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
