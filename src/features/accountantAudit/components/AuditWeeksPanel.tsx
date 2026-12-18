import { formatWeekAmount } from "../utils/auditFormat";
import type { AuditDriverRow } from "../utils/auditDriverRows";
import { formatWeekLabel } from "../utils/auditWeeks";
import { AuditPaymentPill } from "./AuditPaymentPill";

type Props = { row: AuditDriverRow };

const HEAD = "px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-gray-500";
const CELL = "px-4 py-3 text-sm tabular-nums";

/**
 * A click on a week line opens the week's Work Trackers page in a new tab, wherever on the line it
 * lands (spec 06 D10, amended 2026-12-18). A click that already hit the week's own link is the
 * link's own, so the page does not open twice. `open` is `window.open` (a parameter for tests).
 */
export function openWeekPage(
  target: Pick<HTMLElement, "closest">,
  href: string,
  open: (url: string, target: string, features: string) => unknown = (url, name, features) =>
    window.open(url, name, features),
): void {
  if (target.closest("a")) return;
  open(href, "_blank", "noopener,noreferrer");
}

/**
 * The weeks under an open driver of the drivers table: one line per week (Monday to Sunday), newest
 * first, with its Bill #, trips, Subtotal, Total and Paid / Not paid, and under them the total of
 * the listed weeks. The whole line, and the date in it as a real link, open the week's Work
 * Trackers page in a new tab. The currency is in the column heads. docs/specs/accountant-audit-06-weeks-under-driver.md §1 (D5, D8, D9, D10).
 */
export function AuditWeeksPanel({ row }: Props) {
  const name = [row.firstName, row.lastName].filter(Boolean).join(" ") || "Unknown Driver";
  const totalCents = row.weeks.reduce((sum, w) => sum + w.totalCents, 0);

  return (
    <div data-testid="audit-weeks-panel">
      <p className="mb-2 text-[13px] text-gray-600">
        Work trackers of {name} · click a week to open it in Work Trackers
      </p>
      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full whitespace-nowrap">
          <thead>
            <tr className="border-b border-gray-200">
              <th scope="col" className={`${HEAD} text-left`}>
                Work tracker (week)
              </th>
              <th scope="col" className={`${HEAD} text-left`}>
                Bill #
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                Trips
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                Subtotal ({row.payCurrency})
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                Total ({row.payCurrency})
              </th>
              <th scope="col" className={`${HEAD} text-left`}>
                Payment status
              </th>
            </tr>
          </thead>
          <tbody>
            {row.weeks.map((week) => (
              <tr
                key={week.groupId}
                data-testid="audit-week-row"
                onClick={(e) => openWeekPage(e.target as HTMLElement, week.workTrackersHref)}
                className="cursor-pointer border-b border-gray-100 transition-colors hover:bg-[#eef3f8]"
              >
                <td className="px-4 py-3 text-sm">
                  <a
                    href={week.workTrackersHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="audit-week-link"
                    className="font-semibold text-darkBlue hover:underline"
                  >
                    {formatWeekLabel(week.weekStart, week.weekEnd)}
                  </a>
                </td>
                <td className={`${CELL} text-gray-600`}>{week.billNumber}</td>
                <td className={`${CELL} text-right text-gray-600`}>{week.tripCount}</td>
                <td className={`${CELL} text-right text-gray-700`}>
                  {formatWeekAmount(week.subtotalCents)}
                </td>
                <td className={`${CELL} text-right font-semibold text-gray-900`}>
                  {formatWeekAmount(week.totalCents)}
                </td>
                <td className="px-4 py-3">
                  <AuditPaymentPill payment={week.isPaid ? "paid" : "not_paid"} />
                </td>
              </tr>
            ))}
            <tr data-testid="audit-weeks-total" className="bg-gray-50 font-semibold">
              <td className="px-4 py-3 text-sm text-gray-700">
                Total, {row.weeks.length} {row.weeks.length === 1 ? "week" : "weeks"}
              </td>
              <td />
              <td className={`${CELL} text-right text-gray-700`}>{row.tripCount}</td>
              <td className={`${CELL} text-right text-gray-700`}>
                {formatWeekAmount(row.subtotalCents)}
              </td>
              <td className={`${CELL} text-right text-darkBlue`}>{formatWeekAmount(totalCents)}</td>
              <td className="px-4 py-3 text-sm font-medium text-gray-600">
                Paid {formatWeekAmount(row.paidCents)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
