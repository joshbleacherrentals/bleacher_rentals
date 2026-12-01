/**
 * How the numbers of the ROI tab look, on the screen and in the file.
 * docs/specs/accountant-roi-05-tab.md §2.1 (Rounding); D15, D16 and D23 of the plan.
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
