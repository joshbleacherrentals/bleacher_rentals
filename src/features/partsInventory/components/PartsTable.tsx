"use client";

import { formatMoney } from "@/features/quotesAndBookings/utils/formatMoney";
import {
  formatCentsBig,
  noCostNote,
  partDriverLabel,
  rowTotalCents,
  totalsCostLines,
  type PartRow,
  type PartsTotals,
} from "../utils/partRows";

/** An empty cell. */
const DASH = "—";

const HEADER = "px-3 py-2 text-left text-xs font-semibold tracking-wide text-gray-600 uppercase";
const COLUMN_COUNT = 8;

function Dash() {
  return <span className="text-gray-400">{DASH}</span>;
}

export type PartsTableProps = {
  /** Already searched and put in order (docs/specs/parts-inventory-page.md D9). */
  rows: readonly PartRow[];
  /** The row under the table; null (or no rows) draws none. */
  totals: PartsTotals | null;
  /** What the table says in place of the rows when there are none. */
  emptyMessage: string;
  onOpen: (row: PartRow) => void;
};

/**
 * The list of parts: eight columns, in the order of the request (§3.2), and under them the row of
 * totals (§3.4). A row is a button that opens the part window; an empty cell draws a dash. Nothing
 * sorts: the order is fixed by `orderParts`.
 */
export function PartsTable({ rows, totals, emptyMessage, onOpen }: PartsTableProps) {
  return (
    <div className="overflow-x-auto rounded-md border border-gray-200 bg-white">
      <table data-testid="parts-table" className="w-full min-w-[960px] border-collapse text-sm">
        <thead className="border-b border-gray-200 bg-gray-50">
          <tr>
            {[
              "Driver",
              "Zone",
              "Category",
              "Description",
              "Quantity",
              "Notes",
              "Unit Cost",
              "Total Cost",
            ].map((label) => (
              <th key={label} scope="col" className={HEADER}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={COLUMN_COUNT}
                data-testid="parts-empty"
                className="px-3 py-10 text-center text-sm text-gray-500"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row) => <PartTableRow key={row.id} row={row} onOpen={onOpen} />)
          )}
        </tbody>
        {rows.length > 0 && totals && <PartsTotalsRows totals={totals} />}
      </table>
    </div>
  );
}

function PartTableRow({ row, onOpen }: { row: PartRow; onOpen: (row: PartRow) => void }) {
  const driver = partDriverLabel(row);
  const total = rowTotalCents(row);
  return (
    <tr
      data-testid="part-row"
      data-part-id={row.id}
      tabIndex={0}
      onClick={() => onOpen(row)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(row);
        }
      }}
      className="cursor-pointer border-b border-gray-100 align-top last:border-b-0 hover:bg-gray-50 focus-visible:bg-gray-50 focus-visible:outline-none"
    >
      <td data-col="driver" className="px-3 py-2.5 text-gray-900">
        {driver ? driver : <Dash />}
      </td>
      <td data-col="zone" className="px-3 py-2.5 text-gray-700">
        {row.zoneName ? row.zoneName : <Dash />}
      </td>
      <td data-col="category" className="px-3 py-2.5 font-medium text-gray-900">
        {row.categoryName ? row.categoryName : <Dash />}
      </td>
      <td
        data-col="description"
        className="max-w-[260px] truncate px-3 py-2.5 text-gray-700"
        title={row.description ?? undefined}
      >
        {row.description ? row.description : <Dash />}
      </td>
      <td data-col="quantity" className="px-3 py-2.5 text-gray-900">
        {row.quantity}
      </td>
      <td
        data-col="notes"
        className="max-w-[260px] truncate px-3 py-2.5 text-gray-700"
        title={row.notes ?? undefined}
      >
        {row.notes ? row.notes : <Dash />}
      </td>
      <td data-col="unit-cost" className="px-3 py-2.5 whitespace-nowrap text-gray-700">
        {row.unitCostCents == null ? <Dash /> : formatMoney(row.unitCostCents, row.currency)}
      </td>
      <td data-col="total-cost" className="px-3 py-2.5 whitespace-nowrap font-medium text-gray-900">
        {total == null ? <Dash /> : formatCentsBig(total, row.currency)}
      </td>
    </tr>
  );
}

/** The totals row of D7 and, under it, the note about the parts left out of the cost. */
function PartsTotalsRows({ totals }: { totals: PartsTotals }) {
  const costLines = totalsCostLines(totals);
  const note = noCostNote(totals.rowsWithoutCost);
  return (
    <tfoot className="border-t border-gray-200 bg-gray-50">
      <tr data-testid="parts-totals" className="align-top font-semibold text-gray-900">
        <td colSpan={4} className="px-3 py-2.5">
          Total on hand
        </td>
        <td data-testid="parts-total-quantity" className="px-3 py-2.5">
          {totals.quantity}
        </td>
        <td className="px-3 py-2.5" />
        <td className="px-3 py-2.5" />
        <td className="px-3 py-2.5 whitespace-nowrap">
          {costLines.length === 0 ? (
            <span data-testid="parts-total-cost-empty" className="text-gray-400">
              {DASH}
            </span>
          ) : (
            costLines.map((line) => (
              <div key={line} data-testid="parts-total-cost">
                {line}
              </div>
            ))
          )}
        </td>
      </tr>
      {note && (
        <tr>
          <td
            colSpan={COLUMN_COUNT}
            data-testid="parts-total-note"
            className="px-3 pb-2.5 text-xs font-normal text-gray-500"
          >
            {note}
          </td>
        </tr>
      )}
    </tfoot>
  );
}
