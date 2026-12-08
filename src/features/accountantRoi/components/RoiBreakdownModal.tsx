"use client";

import { useMemo, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import type { RoiBreakdownInputs } from "../hooks/useRoiData";
import {
  costBreakdown,
  revenueBreakdown,
  type RoiBreakdown,
  type RoiBreakdownKind,
  type RoiCostLine,
  type RoiRevenueLine,
} from "../utils/roiBreakdown";
import { DASH, formatDay, formatMoney, roiRangeLabel } from "../utils/roiFormat";

/**
 * The window that says what the Revenue or the Costs of a bleacher is made of, for the range of the
 * tab: a list of events, or of work trackers, repairs and GPS days, with one total in the shown
 * currency. docs/specs/accountant-roi-07-breakdown.md §2.4 (the screen) and §2.5 (states); D32 to
 * D45; docs/specs/accountant-roi-09-currency-switch.md §2.4 (D54, D56): amounts in USD or CAD at the
 * fixed rate, no Rate column, no asterisk, and a line that says the rate is fixed.
 *
 * It reads and asks nothing of its own. `inputs` is the data the numbers of the table were made of
 * (`useRoiData`), so the total of a list is the number of the cell. While the data loads again
 * `inputs` is undefined and the window keeps its title and says `Loading...`.
 */

export type RoiBreakdownModalProps = {
  bleacher: { id: string; number: number | null };
  kind: RoiBreakdownKind;
  inputs: RoiBreakdownInputs | undefined; // undefined while the data loads again
  onClose: () => void;
};

const RATE_SENTENCE = "Fixed rate: 1 USD = 1.37 CAD.";
const EMPTY_TEXT = "Nothing in this period.";

const NOTHING: RoiBreakdown<never> = { lines: [], totalCents: 0, hasFallback: false };

type Column = { label: string; align: "left" | "right" };

/** The last column is the shown currency (D56: no Rate column). */
const revenueColumns = (currency: Currency): Column[] => [
  { label: "Event", align: "left" },
  { label: "Starts on", align: "left" },
  { label: "Earned", align: "right" },
  { label: `Earned ${currency}`, align: "right" },
];

const costColumns = (currency: Currency): Column[] => [
  { label: "Date", align: "left" },
  { label: "Type", align: "left" },
  { label: "Description", align: "left" },
  { label: "Amount", align: "right" },
  { label: `Amount ${currency}`, align: "right" },
];

const COST_TYPE: Record<RoiCostLine["kind"], string> = {
  tracker: "Work tracker",
  repair: "Repair",
  gps: "GPS",
};

const HEAD = "px-3 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500";
const TEXT_CELL = "px-3 py-2 text-sm text-gray-700";
const NUMBER_CELL = "whitespace-nowrap px-3 py-2 text-right text-sm tabular-nums text-gray-700";

/** A row's own amount when its currency is not the shown one, and a dash when it is (R32). */
function ownAmountText(cents: number, rowCurrency: Currency, shown: Currency): string {
  return rowCurrency === shown ? DASH : formatMoney(cents, rowCurrency);
}

function Cells({ values }: { values: { text: string; align: "left" | "right" }[] }) {
  return (
    <>
      {values.map((value, index) => (
        <td key={index} className={value.align === "right" ? NUMBER_CELL : TEXT_CELL}>
          {value.text}
        </td>
      ))}
    </>
  );
}

/** The heading, the rows and the one total row, whose last cell is the total in `currency` (D34, D39). */
function BreakdownTable({
  columns,
  totalCents,
  currency,
  children,
}: {
  columns: Column[];
  totalCents: number;
  currency: Currency;
  children: ReactNode;
}) {
  return (
    <table className="min-w-full">
      <thead>
        <tr className="border-b border-gray-200 bg-gray-50">
          {columns.map((column) => (
            <th
              key={column.label}
              scope="col"
              className={`${HEAD} ${column.align === "right" ? "text-right" : "text-left"}`}
            >
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
      <tfoot>
        <tr data-testid="roi-breakdown-total" className="border-t border-gray-200 bg-gray-50">
          <td className={`${TEXT_CELL} font-semibold`}>Total</td>
          {columns.slice(1, -1).map((column) => (
            <td key={column.label} />
          ))}
          <td className={`${NUMBER_CELL} font-semibold`}>{formatMoney(totalCents, currency)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

function RevenueRows({ lines, currency }: { lines: RoiRevenueLine[]; currency: Currency }) {
  return (
    <>
      {lines.map((line) => (
        <tr
          key={line.key}
          data-testid="roi-breakdown-row"
          className="border-b border-gray-100 last:border-b-0"
        >
          <Cells
            values={[
              { text: line.eventName, align: "left" },
              { text: formatDay(line.day), align: "left" },
              {
                text: ownAmountText(line.earnedCents, line.currency, currency),
                align: "right",
              },
              { text: formatMoney(line.shownCents, currency), align: "right" },
            ]}
          />
        </tr>
      ))}
    </>
  );
}

function CostRows({ lines, currency }: { lines: RoiCostLine[]; currency: Currency }) {
  return (
    <>
      {lines.map((line) => (
        <tr
          key={line.key}
          data-testid="roi-breakdown-row"
          className="border-b border-gray-100 last:border-b-0"
        >
          <Cells
            values={[
              {
                // The date of GPS is the period its days are counted over.
                text: line.period
                  ? `${formatDay(line.period.start)} – ${formatDay(line.period.end)}`
                  : formatDay(line.day ?? ""),
                align: "left",
              },
              { text: COST_TYPE[line.kind], align: "left" },
              { text: line.description, align: "left" },
              {
                text: ownAmountText(line.amountCents, line.currency, currency),
                align: "right",
              },
              { text: formatMoney(line.shownCents, currency), align: "right" },
            ]}
          />
        </tr>
      ))}
    </>
  );
}

export function RoiBreakdownModal({ bleacher, kind, inputs, onClose }: RoiBreakdownModalProps) {
  const title = `Bleacher ${bleacher.number ?? DASH} · ${kind === "revenue" ? "Revenue" : "Costs"}`;

  // A bleacher that is not in the live list any more (deleted while the window was open) has nothing.
  const isLive = inputs?.bleachers.some((b) => b.id === bleacher.id) ?? false;

  const revenue = useMemo(() => {
    if (!inputs || kind !== "revenue") return undefined;
    if (!isLive) return NOTHING;
    return revenueBreakdown({
      bleacherId: bleacher.id,
      rows: inputs.earningRows,
      range: inputs.range,
      rates: inputs.rates,
      currency: inputs.currency,
    });
  }, [inputs, kind, isLive, bleacher.id]);

  const costs = useMemo(() => {
    if (!inputs || kind !== "costs") return undefined;
    const own = inputs.bleachers.find((b) => b.id === bleacher.id);
    if (!own) return NOTHING;
    return costBreakdown({
      bleacher: own,
      costs: inputs.costs,
      labels: inputs.labels,
      range: inputs.range,
      today: inputs.today,
      rates: inputs.rates,
      currency: inputs.currency,
    });
  }, [inputs, kind, bleacher.id]);

  const list = revenue ?? costs;

  let body: ReactNode;
  if (!inputs || !list) {
    body = (
      <p data-testid="roi-breakdown-loading" className="py-10 text-center text-sm text-gray-500">
        Loading...
      </p>
    );
  } else if (list.lines.length === 0) {
    body = (
      <p data-testid="roi-breakdown-empty" className="py-10 text-center text-sm text-gray-500">
        {EMPTY_TEXT}
      </p>
    );
  } else {
    body = (
      <>
        {revenue ? (
          <BreakdownTable
            columns={revenueColumns(inputs.currency)}
            totalCents={revenue.totalCents}
            currency={inputs.currency}
          >
            <RevenueRows lines={revenue.lines} currency={inputs.currency} />
          </BreakdownTable>
        ) : (
          <BreakdownTable
            columns={costColumns(inputs.currency)}
            totalCents={list.totalCents}
            currency={inputs.currency}
          >
            <CostRows
              lines={(list as RoiBreakdown<RoiCostLine>).lines}
              currency={inputs.currency}
            />
          </BreakdownTable>
        )}
      </>
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        data-testid="roi-breakdown"
        className="sm:max-w-5xl"
        // Without the line under the title there is nothing to describe the window while it loads.
        {...(inputs ? {} : { "aria-describedby": undefined })}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {inputs && (
            <DialogDescription>
              {`${roiRangeLabel(inputs.range)} · ${RATE_SENTENCE}`}
            </DialogDescription>
          )}
        </DialogHeader>
        <div className="max-h-[70vh] overflow-auto">{body}</div>
      </DialogContent>
    </Dialog>
  );
}
