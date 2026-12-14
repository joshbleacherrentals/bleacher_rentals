import { useState, type ReactNode } from "react";
import {
  BarChart3,
  CircleCheck,
  ClipboardList,
  DollarSign,
  Flame,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { AnalyticsBlock, CARDS_GRID_CLASS, CARD_CLASS, LABEL_CLASS } from "./AnalyticsBlock";
import { formatPercent, formatUsd, formatUsdWhole } from "../utils/analyticsFormat";
import type { AnalyticsFigures } from "../utils/analyticsTypes";

// docs/specs/dashboard-analytics-05-page.md §2.4 (D14 to D18, D27, D40) and the board Main.dc.html;
// the card Active Open Work Orders is that of spec 06 (D43 to D46).
// Six cards of one size in a grid (see CARDS_GRID_CLASS). A card is a top row (an uppercase 12 px
// label and a small icon), a 28 px value and a 13 px grey caption, and, pushed to the bottom, an
// optional footer (the bar of the budget, the button of the welding statistics). The welding
// statistics open in a panel the width of the grid under the cards; the card does not change size.

const RED_TEXT = "text-[#b91c1c]";
const VALUE_CLASS = "mt-1.5 text-[28px] leading-9 font-semibold tabular-nums";
const NOTE_CLASS = "text-[13px] leading-[18px]";

function Card({
  id,
  label,
  icon: Icon,
  badge,
  children,
  footer,
}: {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Something small left of the icon (the badge Over budget). */
  badge?: ReactNode;
  children: ReactNode;
  /** Pushed to the bottom of the card, whatever the height of its row. */
  footer?: ReactNode;
}) {
  return (
    <div
      data-testid={`card-${id}`}
      className={`${CARD_CLASS} box-border flex min-w-0 flex-col px-5 py-4`}
    >
      {/* The top row keeps room for two lines of label, so the values of the cards of a row line up
          when a long label wraps; a box wide enough for every label on one line needs no room. */}
      <div className="flex items-start justify-between gap-2 @xl:min-h-[38px] @6xl:min-h-0 @[88rem]:min-h-[38px]">
        <div className={`${LABEL_CLASS} pt-1.5`}>{label}</div>
        <div className="flex flex-none items-center gap-2">
          {badge}
          <span
            aria-hidden="true"
            className="flex size-7 items-center justify-center rounded-lg bg-[#eef3f8] text-darkBlue"
          >
            <Icon className="size-4" />
          </span>
        </div>
      </div>
      {children}
      {footer !== undefined && <div className="mt-auto pt-3">{footer}</div>}
    </div>
  );
}

function SimpleCard({
  id,
  label,
  icon,
  value,
  note,
}: {
  id: string;
  label: string;
  icon: LucideIcon;
  value: string;
  note: string;
}) {
  return (
    <Card id={id} label={label} icon={icon}>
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
      label="Annual Budget Utilization"
      icon={Wallet}
      badge={
        over ? (
          <span
            data-testid="budget-over-badge"
            className="inline-block rounded-full bg-[#fee2e2] px-2 py-px text-xs leading-[18px] font-semibold whitespace-nowrap text-[#991b1b]"
          >
            Over budget
          </span>
        ) : undefined
      }
      footer={
        <>
          <div className="mb-1.5 h-1.5 overflow-hidden rounded-[3px] bg-[#e5e7eb]">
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
        </>
      }
    >
      <div
        data-testid="budget-value"
        className={`${VALUE_CLASS} ${over ? RED_TEXT : "text-darkBlue"}`}
      >
        {budget.usedRatio === null ? "—" : formatPercent(budget.usedRatio)}
      </div>
      <div data-testid="budget-line-2" className={`${NOTE_CLASS} text-[#6b7280]`}>
        {line2}
      </div>
    </Card>
  );
}

/**
 * Welding Spend: the sum on welding, and at the bottom a button that opens the statistics. The card
 * keeps its size; the statistics are drawn by WeldingStatsPanel under the grid.
 */
export function WeldingCard({
  figures,
  open,
  onToggle,
}: {
  figures: AnalyticsFigures;
  open: boolean;
  onToggle: () => void;
}) {
  const { cards, period } = figures;
  const periodWord = period.kind === "all" ? "All-time" : String(period.year);

  return (
    <Card
      id="welding"
      label="Welding Spend"
      icon={Flame}
      footer={
        <button
          type="button"
          data-testid="welding-stats-toggle"
          aria-expanded={open}
          aria-controls="welding-stats-panel"
          onClick={onToggle}
          className="cursor-pointer text-[13px] leading-5 font-medium text-[#1d62a3] hover:underline"
        >
          {open ? "Hide statistics" : "Show statistics"}
        </button>
      }
    >
      <div data-testid="card-welding-value" className={`${VALUE_CLASS} text-darkBlue`}>
        {formatUsd(cards.weldingSpendCents)}
      </div>
      <div data-testid="card-welding-note" className={`${NOTE_CLASS} text-[#6b7280]`}>
        {`${periodWord} spend on welding`}
      </div>
    </Card>
  );
}

const STATS_ROW_GRID =
  "grid grid-cols-[minmax(0,1fr)_72px_110px] @xl:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)_72px_110px] items-center gap-x-4";

/**
 * The welding services by damage category, with the share of their number and their sum, and a bar
 * for the share. A category with no welding service has no row. The panel is as wide as the cards.
 */
export function WeldingStatsPanel({ figures }: { figures: AnalyticsFigures }) {
  const { weldingByCategory } = figures;
  return (
    <div id="welding-stats-panel">
      <AnalyticsBlock
        id="welding"
        title="Welding spend by damage category"
        note="Share of the welding services and their sum"
      >
        <div role="table" aria-label="Welding spend by damage category" data-testid="welding-stats">
          <div
            role="row"
            className={`${STATS_ROW_GRID} border-t border-b border-[#e5e7eb] bg-[#f9fafb] px-5 py-2.5 ${LABEL_CLASS}`}
          >
            <div role="columnheader">Category</div>
            <div aria-hidden="true" className="hidden @xl:block" />
            <div role="columnheader" className="text-right">
              Percent
            </div>
            <div role="columnheader" className="text-right">
              Sum
            </div>
          </div>
          {weldingByCategory.length === 0 ? (
            <div
              data-testid="welding-stats-empty"
              className="px-5 py-3 text-sm leading-5 text-[#6b7280]"
            >
              No welding services
            </div>
          ) : (
            weldingByCategory.map((row) => (
              <div
                key={row.categoryId ?? "none"}
                role="row"
                className={`${STATS_ROW_GRID} border-t border-[#f3f4f6] px-5 py-2.5 text-sm leading-5 text-[#111827] [&:nth-child(2)]:border-t-0`}
              >
                <div role="cell" className="min-w-0 break-words">
                  {row.name}
                </div>
                <div
                  aria-hidden="true"
                  className="hidden h-2 overflow-hidden rounded bg-[#f3f4f6] @xl:block"
                >
                  <div
                    className="h-full rounded bg-darkBlue"
                    style={{ width: `${Math.min(100, row.share * 100).toFixed(1)}%` }}
                  />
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
      </AnalyticsBlock>
    </div>
  );
}

export function AnalyticsCards({
  figures,
  defaultWeldingOpen = false,
}: {
  figures: AnalyticsFigures;
  /** Draws the welding statistics at first; for a test, which cannot click the button. */
  defaultWeldingOpen?: boolean;
}) {
  const [weldingOpen, setWeldingOpen] = useState(defaultWeldingOpen);
  const { cards, period } = figures;
  const open = cards.openWorkOrders;
  const periodWord = period.kind === "all" ? "All-time" : String(period.year);

  return (
    <div className="@container flex flex-col gap-4">
      <div className={CARDS_GRID_CLASS}>
        <SimpleCard
          id="total"
          label="Total Fleet Maintenance Spend"
          icon={DollarSign}
          value={formatUsd(cards.totalSpendCents)}
          note={`${periodWord} spend across ${cards.bleachersTotal} bleachers`}
        />
        <SimpleCard
          id="ready"
          label="Bleachers Ready"
          icon={CircleCheck}
          value={formatPercent(cards.ready.ratio)}
          note={`${cards.ready.ready} of ${cards.ready.total} ready to go`}
        />
        <SimpleCard
          id="avg"
          label="Avg Maint Spend / Bleacher"
          icon={BarChart3}
          value={formatUsd(cards.avgPerBleacherCents)}
          note={`Range: ${formatUsdWhole(cards.rangeCents.min)} – ${formatUsdWhole(cards.rangeCents.max)}`}
        />
        <SimpleCard
          id="open"
          label="Active Open Work Orders"
          icon={ClipboardList}
          value={String(open.bleachers)}
          note={
            open.reports === 0
              ? "No open damage reports"
              : `${open.reports} open ${open.reports === 1 ? "report" : "reports"}`
          }
        />
        <BudgetCard figures={figures} />
        <WeldingCard
          figures={figures}
          open={weldingOpen}
          onToggle={() => setWeldingOpen((value) => !value)}
        />
      </div>
      {weldingOpen && <WeldingStatsPanel figures={figures} />}
    </div>
  );
}
