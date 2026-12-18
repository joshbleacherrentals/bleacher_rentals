"use client";

import { Fragment } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronRight } from "lucide-react";
import {
  formatTotalsAmounts,
  sumByCurrency,
} from "@/features/quotesAndBookings/utils/eventCurrency";
import type { AuditDriverRow } from "../utils/auditDriverRows";
import { formatDriverDistance, formatDriverDriveTime, formatPayAmount } from "../utils/auditFormat";
import type { AuditSort, AuditSortKey } from "../utils/auditSort";
import { AuditAvatar } from "./AuditAvatar";
import { AuditWeeksPanel } from "./AuditWeeksPanel";

type Props = {
  rows: AuditDriverRow[];
  sort: AuditSort;
  onSort: (key: AuditSortKey) => void;
  /** The drivers that are open, with their weeks under the row (spec 06 D7). */
  openDrivers: ReadonlySet<string>;
  /** A click on a row or on its chevron asks to open or close that driver. */
  onToggle: (driverUuid: string) => void;
  emptyMessage: string;
};

type Align = "left" | "right";

/** The numbers sit on the right edge of their column, so the digits line up row under row. */
const COLUMNS: { key: AuditSortKey; label: string; align: Align }[] = [
  { key: "driver", label: "Driver", align: "left" },
  { key: "distance", label: "Distance", align: "right" },
  { key: "time", label: "Drive Time", align: "right" },
  { key: "trips", label: "Trips", align: "right" },
  { key: "subtotal", label: "Trips Subtotal", align: "right" },
  { key: "paid", label: "Paid", align: "right" },
];

const HEADER_CELL = "px-5 py-3 text-xs font-semibold uppercase tracking-wider";

/** The cell of a number: right-aligned, never wrapped, digits of one width. */
const NUMBER_CELL = "whitespace-nowrap px-5 py-3.5 text-right text-sm tabular-nums";

/** The column the rows are sorted by reads darker than the rest, so the order is easy to follow. */
function numberTone(sort: AuditSort, key: AuditSortKey): string {
  return sort.key === key ? "font-semibold text-darkBlue" : "text-gray-600";
}

/**
 * A header: a button in the `<th>`, `aria-sort`, an arrow (R22), as Collections' `SortHeader`. A
 * `caption` goes under the button, outside it, so a click on it does not sort.
 */
function SortHeader({
  label,
  sortKey,
  sort,
  align,
  onSort,
  caption,
  captionTitle,
}: {
  label: string;
  sortKey: AuditSortKey;
  sort: AuditSort;
  align: Align;
  onSort: (key: AuditSortKey) => void;
  caption?: string;
  captionTitle?: string;
}) {
  const active = sort.key === sortKey;
  const ariaSort = !active ? "none" : sort.direction === "asc" ? "ascending" : "descending";
  const Icon = !active ? ArrowUpDown : sort.direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={`${HEADER_CELL} ${align === "right" ? "text-right" : "text-left"}`}
    >
      <button
        type="button"
        data-testid={`audit-sort-${sortKey}`}
        onClick={() => onSort(sortKey)}
        className={`inline-flex cursor-pointer items-center gap-1 uppercase tracking-wider hover:text-gray-800 ${
          align === "right" ? "flex-row-reverse" : ""
        } ${active ? "text-darkBlue" : "text-gray-500"}`}
      >
        <span>{label}</span>
        <Icon className={`size-3 ${active ? "" : "opacity-45"}`} aria-hidden="true" />
      </button>
      {caption && (
        <div
          title={captionTitle}
          data-testid={`audit-${sortKey}-total`}
          className="mt-0.5 whitespace-nowrap text-xs font-medium normal-case tabular-nums tracking-normal text-gray-700"
        >
          {caption}
        </div>
      )}
    </th>
  );
}

/**
 * The drivers table of the Audit tab, in the scorecard's style: the card, the grey header row, the
 * text sizes and the hover. Six columns and no `#` (spec 05 D18); distance in kilometres and miles
 * (D16); Trips Subtotal and Paid with the driver's currency (spec 06 D1, D6); every header sorts
 * (spec 05 D19). A click on a row opens or closes the driver's weeks under it (spec 06 D7). The
 * name is plain text: it no longer leads to the driver page (amended 2026-12-18, the user's
 * request; the page and its `driver` parameter stay in the code). The look: initials
 * beside the name, a chevron before it, the numbers on the right, the sorted column darker.
 * Which drivers are open is the parent's (so a test can show an open one).
 * docs/specs/accountant-audit-05-drivers-table.md §2.3 (R2, R22, R24, R25);
 * accountant-audit-06-weeks-under-driver.md §2.4.
 */
export function AuditDriversTable({
  rows,
  sort,
  onSort,
  openDrivers,
  onToggle,
  emptyMessage,
}: Props) {
  // The totals of the rows listed (so a search narrows them), one per currency: USD and CAD do not
  // add up. Whole dollars, as the Subtotal and Tax headers of /quotes-bookings.
  const totalOf = (cents: (r: AuditDriverRow) => number) =>
    formatTotalsAmounts(
      sumByCurrency(
        rows,
        (r) => cents(r),
        (r) => r.payCurrency,
      ),
    );
  const captions: Partial<Record<AuditSortKey, { text: string; title: string }>> = {
    subtotal: {
      text: totalOf((r) => r.subtotalCents),
      title: "Total of the Trips Subtotal of the drivers listed",
    },
    paid: { text: totalOf((r) => r.paidCents), title: "Total paid for the drivers listed" },
  };

  return (
    <div
      data-testid="audit-drivers-table"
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
                  onSort={onSort}
                  caption={captions[c.key]?.text}
                  captionTitle={captions[c.key]?.title}
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const name =
                [row.firstName, row.lastName].filter(Boolean).join(" ") || "Unknown Driver";
              const open = openDrivers.has(row.driverUuid);
              const Chevron = open ? ChevronDown : ChevronRight;
              return (
                <Fragment key={row.driverUuid}>
                  <tr
                    data-testid="audit-driver-row"
                    data-driver-uuid={row.driverUuid}
                    onClick={(e) => {
                      // The chevron button toggles by itself.
                      if ((e.target as HTMLElement).closest("a, button")) return;
                      onToggle(row.driverUuid);
                    }}
                    className={`group cursor-pointer border-b border-gray-100 transition-colors hover:bg-gray-50 ${
                      open ? "bg-gray-50" : "last:border-b-0"
                    }`}
                  >
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          data-testid="audit-driver-toggle"
                          aria-expanded={open}
                          aria-label={`${open ? "Hide" : "Show"} weeks of ${name}`}
                          onClick={() => onToggle(row.driverUuid)}
                          className="inline-flex cursor-pointer rounded text-gray-500 hover:text-darkBlue"
                        >
                          <Chevron aria-hidden="true" className="size-4" />
                        </button>
                        <AuditAvatar name={name} />
                        <span className="font-semibold text-darkBlue">{name}</span>
                      </div>
                    </td>
                    <td className={`${NUMBER_CELL} ${numberTone(sort, "distance")}`}>
                      {formatDriverDistance(row.distanceMeters)}
                    </td>
                    <td className={`${NUMBER_CELL} ${numberTone(sort, "time")}`}>
                      {formatDriverDriveTime(row.driveMinutes)}
                    </td>
                    <td className={`${NUMBER_CELL} ${numberTone(sort, "trips")}`}>
                      {row.tripCount}
                    </td>
                    <td className={`${NUMBER_CELL} ${numberTone(sort, "subtotal")}`}>
                      {formatPayAmount(row.subtotalCents, row.payCurrency)}
                    </td>
                    <td className={`${NUMBER_CELL} ${numberTone(sort, "paid")}`}>
                      {formatPayAmount(row.paidCents, row.payCurrency)}
                    </td>
                  </tr>
                  {open && (
                    <tr
                      data-testid="audit-weeks-row"
                      className="border-b border-gray-200 bg-gray-50"
                    >
                      <td colSpan={COLUMNS.length} className="px-5 pb-5 pl-16 pt-0">
                        <AuditWeeksPanel row={row} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={COLUMNS.length}
                  data-testid="audit-drivers-empty"
                  className="px-5 py-12 text-center text-gray-400"
                >
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
