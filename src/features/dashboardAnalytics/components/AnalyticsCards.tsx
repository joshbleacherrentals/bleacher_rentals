import { useState, type ReactNode } from "react";
import { CARD_CLASS, LABEL_CLASS } from "./AnalyticsBlock";
import { formatPercent, formatUsd, formatUsdWhole } from "../utils/analyticsFormat";
import type { AnalyticsFigures } from "../utils/analyticsTypes";

// docs/specs/dashboard-analytics-05-page.md §2.4 (D14 to D18, D27, D40) and the board Main.dc.html;
// the card Active Open Work Orders is that of spec 06 (D43 to D46).
// Six cards share one row and wrap when the screen is narrow. A card is an uppercase 12 px label,
// a 28 px value and a 13 px grey caption.

const RED_TEXT = "text-[#b91c1c]";
const VALUE_CLASS = "text-[28px] leading-9 font-semibold tabular-nums";
const NOTE_CLASS = "text-[13px] leading-[18px]";

function Card({
  id,
  label,
  children,
  className = "",
  sizeClass = "flex-[1_1_230px]",
}: {
  id: string;
  label: ReactNode;
  children: ReactNode;
  className?: string;
  /** How the card grows in the row; the default shares the row with the other cards. */
  sizeClass?: string;
}) {
  return (
    <div
      data-testid={`card-${id}`}
      className={`${CARD_CLASS} box-border min-w-0 ${sizeClass} px-5 py-4 ${className}`}
    >
      {label}
      {children}
    </div>
  );
}

function SimpleCard({
  id,
  label,
  value,
  note,
}: {
  id: string;
  label: string;
  value: string;
  note: string;
}) {
  return (
    <Card id={id} label={<div className={LABEL_CLASS}>{label}</div>}>
      <div data-testid={`card-${id}-value`} className={`${VALUE_CLASS} text-darkBlue`}>
        {value}
      </div>
      <div data-testid={`card-${id}-note`} className={`${NOTE_CLASS} text-[#6b7280]`}>
        {note}
      </div>
    </Card>
  );
}

/** The width of the bar: the used share, never more than the whole bar; empty with no budget. */
function barWidth(ratio: number | null): string {
  return ratio === null ? "0%" : `${Math.min(100, ratio * 100).toFixed(1)}%`;
}

function BudgetCard({ figures }: { figures: AnalyticsFigures }) {
  const { budget } = figures.cards;
  const { period } = figures;
  const isSet = budget.setCents !== null && budget.remainingCents !== null;
  const over = budget.isOver;

  const line1 = isSet
    ? `Spent: ${formatUsdWhole(budget.spentCents)} | Remaining: ${formatUsdWhole(budget.remainingCents ?? 0)}`
    : "Budget not set";
  const line2 = isSet
    ? period.kind === "all"
      ? `Budgets of all years: ${formatUsdWhole(budget.setCents ?? 0)}`
      : `Budget ${period.year}: ${formatUsdWhole(budget.setCents ?? 0)}`
    : period.kind === "all"
      ? "No budget is set for any year"
      : `No budget is set for ${period.year}`;

  return (
    <Card
      id="budget"
      label={
        <div className="flex items-center justify-between gap-2">
          <div className={LABEL_CLASS}>Annual Budget Utilization</div>
          {over && (
            <span
              data-testid="budget-over-badge"
              className="inline-block rounded-full bg-[#fee2e2] px-2 py-px text-xs leading-[18px] font-semibold whitespace-nowrap text-[#991b1b]"
            >
              Over budget
            </span>
          )}
        </div>
      }
    >
      <div
        data-testid="budget-value"
        className={`${VALUE_CLASS} ${over ? RED_TEXT : "text-darkBlue"}`}
      >
        {budget.usedRatio === null ? "—" : formatPercent(budget.usedRatio)}
      </div>
      <div className="mt-1 mb-2 h-1.5 overflow-hidden rounded-[3px] bg-[#e5e7eb]">
        <div
          data-testid="budget-bar-fill"
          className={`h-full ${over ? "bg-[#dc2626]" : "bg-[#10365a]"}`}
          style={{ width: barWidth(budget.usedRatio) }}
        />
      </div>
      <div
        data-testid="budget-line-1"
        className={`${NOTE_CLASS} ${over ? RED_TEXT : "text-[#6b7280]"}`}
      >
        {line1}
      </div>
      <div data-testid="budget-line-2" className={`${NOTE_CLASS} text-[#6b7280]`}>
        {line2}
      </div>
    </Card>
  );
}

/**
 * Welding Spend: the sum on welding, and at the bottom a button that opens the statistics inside
 * the card: the welding services by damage category, with the share of their number and their sum.
 * A category with no welding service has no row.
 */
export function WeldingCard({
  figures,
  defaultOpen = false,
}: {
  figures: AnalyticsFigures;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const { cards, period, weldingByCategory } = figures;
  const periodWord = period.kind === "all" ? "All-time" : String(period.year);

  return (
    <Card
      id="welding"
      className="flex flex-col"
      // Open, the card is as wide as its table and does not stretch over an empty row.
      sizeClass={open ? "flex-[0_1_460px]" : undefined}
      label={<div className={LABEL_CLASS}>Welding Spend</div>}
    >
      <div data-testid="card-welding-value" className={`${VALUE_CLASS} text-darkBlue`}>
        {formatUsd(cards.weldingSpendCents)}
      </div>
      <div data-testid="card-welding-note" className={`${NOTE_CLASS} text-[#6b7280]`}>
        {`${periodWord} spend on welding`}
      </div>
      {open && (
        <div
          role="table"
          aria-label="Welding spend by damage category"
          data-testid="welding-stats"
          className="mt-3 w-full max-w-[420px] text-base leading-6"
        >
          <div
            role="row"
            className="grid grid-cols-[minmax(0,1fr)_68px_100px] gap-x-2 border-b border-[#e5e7eb] px-1 pb-1.5 text-sm font-medium text-[#6b7280]"
          >
            <div role="columnheader">Category</div>
            <div role="columnheader" className="text-right">
              Percent
            </div>
            <div role="columnheader" className="text-right">
              Sum
            </div>
          </div>
          {weldingByCategory.length === 0 ? (
            <div data-testid="welding-stats-empty" className="pt-2 text-[#6b7280]">
              No welding services
            </div>
          ) : (
            weldingByCategory.map((row, index) => (
              <div
                key={row.categoryId ?? "none"}
                role="row"
                className={`grid grid-cols-[minmax(0,1fr)_68px_100px] gap-x-2 border-t border-[#f3f4f6] px-1 py-1.5 ${index % 2 === 1 ? "bg-[#f9fafb]" : ""}`}
              >
                <div role="cell" className="min-w-0 break-words">
                  {row.name}
                </div>
                <div role="cell" className="text-right tabular-nums">
                  {formatPercent(row.share)}
                </div>
                <div role="cell" className="text-right tabular-nums">
                  {formatUsd(row.spendCents)}
                </div>
              </div>
            ))
          )}
        </div>
      )}
      <button
        type="button"
        data-testid="welding-stats-toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="mt-auto cursor-pointer self-start pt-3 text-[13px] leading-5 font-medium text-[#1d62a3] hover:underline"
      >
        {open ? "Hide statistics" : "Show statistics"}
      </button>
    </Card>
  );
}

export function AnalyticsCards({ figures }: { figures: AnalyticsFigures }) {
  const { cards, period } = figures;
  const open = cards.openWorkOrders;
  const periodWord = period.kind === "all" ? "All-time" : String(period.year);

  return (
    <div className="flex flex-wrap gap-4">
      <SimpleCard
        id="total"
        label="Total Fleet Maintenance Spend"
        value={formatUsd(cards.totalSpendCents)}
        note={`${periodWord} spend across ${cards.bleachersTotal} bleachers`}
      />
      <SimpleCard
        id="ready"
        label="Bleachers Ready"
        value={formatPercent(cards.ready.ratio)}
        note={`${cards.ready.ready} of ${cards.ready.total} ready to go`}
      />
      <SimpleCard
        id="avg"
        label="Avg Maint Spend / Bleacher"
        value={formatUsd(cards.avgPerBleacherCents)}
        note={`Range: ${formatUsdWhole(cards.rangeCents.min)} – ${formatUsdWhole(cards.rangeCents.max)}`}
      />
      <SimpleCard
        id="open"
        label="Active Open Work Orders"
        value={String(open.bleachers)}
        note={
          open.reports === 0
            ? "No open damage reports"
            : `${open.reports} open ${open.reports === 1 ? "report" : "reports"}`
        }
      />
      <BudgetCard figures={figures} />
      <WeldingCard figures={figures} />
    </div>
  );
}
