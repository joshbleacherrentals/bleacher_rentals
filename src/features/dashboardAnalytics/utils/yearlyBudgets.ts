import type { AnalyticsBudget } from "./analyticsTypes";

/**
 * The fixed rate that turns a CAD budget into USD: 1 USD = 1.37 CAD. It is not the Frankfurter rate
 * of the day that CAD repairs use; a budget is a plan for the year, so it has one rate that does not
 * move. Set by the Budget tab of Maintenance Settings.
 */
export const BUDGET_CAD_PER_USD = 1.37;

/** A CAD amount in USD, to the nearest cent. */
export function cadBudgetToUsdCents(cadCents: number): number {
  return Math.round(cadCents / BUDGET_CAD_PER_USD);
}

type YearTotals = { usdCents: number; cadCents: number };

/**
 * The budgets above 0, added up by year and currency. A row of exactly 0 counts as not set (D40),
 * and a currency that is neither USD nor CAD is not read. The database keeps one row per year and
 * currency, but adding is safe if a year ever had two.
 */
function totalsByYear(budgets: readonly AnalyticsBudget[]): Map<number, YearTotals> {
  const byYear = new Map<number, YearTotals>();
  for (const b of budgets) {
    if (b.amountCents <= 0) continue;
    if (b.currency !== "USD" && b.currency !== "CAD") continue;
    const totals = byYear.get(b.year) ?? { usdCents: 0, cadCents: 0 };
    if (b.currency === "USD") totals.usdCents += b.amountCents;
    else totals.cadCents += b.amountCents;
    byYear.set(b.year, totals);
  }
  return byYear;
}

function yearTotalUsdCents(totals: YearTotals | undefined): number {
  if (!totals) return 0;
  return totals.usdCents + cadBudgetToUsdCents(totals.cadCents);
}

/**
 * The budget of one year in USD. A year with only one budget uses only that one (a CAD one
 * converted at 1.37); a year with both adds the CAD one, converted, to the USD one. 0 when the year
 * has none, which the page shows as "Budget not set".
 */
export function yearBudgetUsdCents(budgets: readonly AnalyticsBudget[], year: number): number {
  return yearTotalUsdCents(totalsByYear(budgets).get(year));
}

/**
 * The budgets of all years in USD: the sum of each year's figure, every year joined the same way.
 * A year is converted on its own, so the total equals the sum of the yearly figures on the page.
 */
export function allYearsBudgetUsdCents(budgets: readonly AnalyticsBudget[]): number {
  let total = 0;
  for (const totals of totalsByYear(budgets).values()) total += yearTotalUsdCents(totals);
  return total;
}
