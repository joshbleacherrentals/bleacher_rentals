"use client";

import { useMemo, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { RoiBreakdownInputs } from "../hooks/useRoiData";
import {
  costBreakdown,
  revenueBreakdown,
  type RoiBreakdown,
  type RoiBreakdownKind,
  type RoiCostLine,
  type RoiRevenueLine,
} from "../utils/roiBreakdown";
import { DASH, formatDay, formatMoney, formatRate, roiRangeLabel } from "../utils/roiFormat";

/**
 * The window that says what the Revenue or the Costs of a bleacher is made of, for the range of the
 * tab: a list of payments, or of work trackers, repairs and GPS days, with one total in USD.
 * docs/specs/accountant-roi-07-breakdown.md §2.4 (the screen) and §2.5 (states); D32 to D45.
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

const RATE_SENTENCE = "Rate is USD for 1 CAD on the day of the row.";
const FIXED_RATE_NOTE =
  "* Converted at the fixed rate 1 USD = 1.37 CAD because the exchange rates are not available.";
const EMPTY_TEXT = "Nothing in this period.";

const NOTHING: RoiBreakdown<never> = { lines: [], totalUsdCents: 0, hasFallback: false };

type Column = { label: string; align: "left" | "right" };

const REVENUE_COLUMNS: Column[] = [
  { label: "Event", align: "left" },
  { label: "Paid on", align: "left" },
  { label: "Payment", align: "right" },
  { label: "Earned", align: "right" },
  { label: "Rate", align: "right" },
  { label: "Earned USD", align: "right" },
];

const COST_COLUMNS: Column[] = [
  { label: "Date", align: "left" },
  { label: "Type", align: "left" },
  { label: "Description", align: "left" },
  { label: "Amount", align: "right" },
  { label: "Rate", align: "right" },
  { label: "Amount USD", align: "right" },
];

const COST_TYPE: Record<RoiCostLine["kind"], string> = {
  tracker: "Work tracker",
  repair: "Repair",
  gps: "GPS",
};

const HEAD = "px-3 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500";
const TEXT_CELL = "px-3 py-2 text-sm text-gray-700";
const NUMBER_CELL = "whitespace-nowrap px-3 py-2 text-right text-sm tabular-nums text-gray-700";

/** A rate with an asterisk when the fixed rate was used; a dash for a USD row, which has none. */
function rateText(rate: number | null, usedFallback: boolean): string {
  return rate === null ? DASH : `${formatRate(rate)}${usedFallback ? "*" : ""}`;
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

/** The heading, the rows and the one total row, whose last cell is the USD total (D34, D39). */
function BreakdownTable({
  columns,
  totalUsdCents,
  children,
}: {
  columns: Column[];
  totalUsdCents: number;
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
          <td className={`${NUMBER_CELL} font-semibold`}>{formatMoney(totalUsdCents, "USD")}</td>
        </tr>
      </tfoot>
    </table>
  );
}

function RevenueRows({ lines }: { lines: RoiRevenueLine[] }) {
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
              { text: formatMoney(line.paymentCents, line.currency), align: "right" },
              {
                text: line.currency === "USD" ? DASH : formatMoney(line.earnedCents, line.currency),
                align: "right",
              },
              { text: rateText(line.rate, line.usedFallback), align: "right" },
              { text: formatMoney(line.usdCents, "USD"), align: "right" },
            ]}
          />
        </tr>
      ))}
    </>
  );
}

function CostRows({ lines }: { lines: RoiCostLine[] }) {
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
                text: line.currency === "USD" ? DASH : formatMoney(line.amountCents, line.currency),
                align: "right",
              },
              { text: rateText(line.rate, line.usedFallback), align: "right" },
              { text: formatMoney(line.usdCents, "USD"), align: "right" },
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
          <BreakdownTable columns={REVENUE_COLUMNS} totalUsdCents={revenue.totalUsdCents}>
            <RevenueRows lines={revenue.lines} />
          </BreakdownTable>
        ) : (
          <BreakdownTable columns={COST_COLUMNS} totalUsdCents={list.totalUsdCents}>
            <CostRows lines={(list as RoiBreakdown<RoiCostLine>).lines} />
          </BreakdownTable>
        )}
        {list.hasFallback && (
          <p data-testid="roi-breakdown-note" className="mt-3 text-xs text-gray-500">
            {FIXED_RATE_NOTE}
          </p>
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
