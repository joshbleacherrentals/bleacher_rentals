import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import type { RoiRange } from "./gpsCosts";

/**
 * How the numbers of the ROI tab look, on the screen and in the file.
 * docs/specs/accountant-roi-05-tab.md §2.1 (Rounding); D15, D16 and D23 of the plan. The money,
 * rates and days of the modals (docs/specs/accountant-roi-07-breakdown.md §2.1, D39) are at the end.
 *
 * Everything is worked out exactly and rounded only here. A value is rounded half away from zero
 * (`Intl.NumberFormat` does this by default): to whole dollars, or to two decimals for a percent.
 */
export const DASH = "—";

const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const WHOLE_PLAIN = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
  useGrouping: false,
});
const PERCENT = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const PERCENT_PLAIN = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: false,
});

/** The sign and the digits of whole dollars: a value that rounds to 0 has no sign, never `-$0`. */
function wholeDollars(cents: number, format: Intl.NumberFormat): { sign: string; digits: string } {
  const digits = format.format(Math.abs(cents) / 100);
  return { sign: cents < 0 && digits !== "0" ? "-" : "", digits };
}

/** "$3,895", "-$1,234", "$0". */
export function formatDollars(cents: number): string {
  const { sign, digits } = wholeDollars(cents, WHOLE);
  return `${sign}$${digits}`;
}

/** "380.86%", "-100.00%", or the dash when there is no number. */
export function formatPercent(value: number | null): string {
  return value === null ? DASH : `${PERCENT.format(value)}%`;
}

/** The dollars of the file: "3895", "-1234", "0" (D23). */
export function csvDollars(cents: number): string {
  const { sign, digits } = wholeDollars(cents, WHOLE_PLAIN);
  return `${sign}${digits}`;
}

/** The percent of the file: "380.86", "-100.00", and an empty cell where the screen has the dash. */
export function csvPercent(value: number | null): string {
  return value === null ? "" : PERCENT_PLAIN.format(value);
}

const CENTS = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const RATE = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
  useGrouping: false,
});

const CURRENCY_SIGN: Record<Currency, string> = { USD: "$", CAD: "C$" };

/**
 * Dollars and cents of the modals (D39): "$1,947.50", "-$600.00", "C$1,947.50". A value that rounds
 * to 0.00 has no sign, never `-$0.00`.
 */
export function formatMoney(cents: number, currency: Currency): string {
  const digits = CENTS.format(Math.abs(cents) / 100);
  const sign = cents < 0 && digits !== "0.00" ? "-" : "";
  return `${sign}${CURRENCY_SIGN[currency]}${digits}`;
}

/** A rate of the modals: "0.7400". */
export function formatRate(rate: number): string {
  return RATE.format(rate);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A day as "Mar 5, 2031". Read from the text, so no time zone can move it; unreadable text stays. */
export function formatDay(day: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return day;
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return day;
  return `${month} ${Number(match[3])}, ${match[1]}`;
}

/** The range of the tab in words: "Oct 1, 2026 – Dec 31, 2026", "From …", "Until …" or "All time". */
export function roiRangeLabel(range: RoiRange): string {
  if (range.from !== null && range.to !== null) {
    return `${formatDay(range.from)} \u2013 ${formatDay(range.to)}`;
  }
  if (range.from !== null) return `From ${formatDay(range.from)}`;
  if (range.to !== null) return `Until ${formatDay(range.to)}`;
  return "All time";
}
