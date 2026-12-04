/** A row of `MaintenanceBudgets` as the Budget tab reads it. */
export type BudgetRow = {
  id: string;
  year: number | null;
  currency: string | null;
  amount_cents: number | null;
};

export const BUDGET_CURRENCIES = ["USD", "CAD"] as const;
export type BudgetCurrency = (typeof BUDGET_CURRENCIES)[number];

/** A new budget starts with USD; CAD is the exception. */
export const DEFAULT_BUDGET_CURRENCY: BudgetCurrency = "USD";

/** `amount_cents` is a 32-bit integer in the database. */
export const MAX_BUDGET_CENTS = 2_147_483_647;

export type BudgetField = "year" | "currency" | "amount";

type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

const YEAR_HINT = "Enter a four-digit year, for example 2026.";
const AMOUNT_HINT = "Enter an amount greater than 0, for example 10000.50.";

/** A year is four digits, with no leading zero (1000 to 9999). */
export function parseBudgetYear(raw: string): Parsed<number> {
  const text = raw.trim();
  if (!/^[1-9]\d{3}$/.test(text)) return { ok: false, message: YEAR_HINT };
  return { ok: true, value: Number(text) };
}

/**
 * Dollars and cents into cents, by the digits, never through a float. A leading $ and commas are
 * accepted; at most two decimals; more than 0 and no more than the database column holds.
 */
export function parseBudgetAmount(raw: string): Parsed<number> {
  const text = raw.replace(/[$,\s]/g, "");
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return { ok: false, message: AMOUNT_HINT };

  const whole = match[1].replace(/^0+(?=\d)/, "");
  const fraction = (match[2] ?? "").padEnd(2, "0");
  // More than ten digits is already beyond the column, and keeps the arithmetic below exact.
  if (whole.length > 10) return { ok: false, message: "The amount is too large." };

  const cents = Number(whole) * 100 + Number(fraction);
  if (cents <= 0) return { ok: false, message: AMOUNT_HINT };
  if (cents > MAX_BUDGET_CENTS) return { ok: false, message: "The amount is too large." };
  return { ok: true, value: cents };
}

/** Cents as the text of the amount field: always two decimals, no separators ("10000.50"). */
export function centsToAmountInput(cents: number | null): string {
  if (cents === null) return "";
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

/** Cents as shown in the table: thousands separators and two decimals, or a dash when empty. */
export function formatBudgetAmount(cents: number | null): string {
  if (cents === null) return "—";
  const whole = Math.floor(cents / 100).toLocaleString("en-US");
  return `${whole}.${String(cents % 100).padStart(2, "0")}`;
}

function currencyRank(currency: string | null): number {
  const index = BUDGET_CURRENCIES.findIndex((c) => c === currency);
  return index === -1 ? BUDGET_CURRENCIES.length : index;
}

/**
 * The order of the table: the newer years first, USD before CAD within a year. A row with no year
 * goes last, and a tie is broken by id so the order never jumps between renders. Returns a new list.
 */
export function sortBudgets<T extends BudgetRow>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    if (a.year === null && b.year !== null) return 1;
    if (a.year !== null && b.year === null) return -1;
    if (a.year !== null && b.year !== null && a.year !== b.year) return b.year - a.year;

    const byCurrency = currencyRank(a.currency) - currencyRank(b.currency);
    if (byCurrency !== 0) return byCurrency;

    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export type BudgetValues = { year: number; currency: BudgetCurrency; amountCents: number };

export type BudgetCheck =
  | ({ ok: true } & BudgetValues)
  | { ok: false; field: BudgetField; message: string };

/**
 * Whether what the window holds may be saved. The year is four digits, the currency is USD or CAD,
 * the amount is more than 0, and no other budget has the same year and currency (the database has
 * `unique (year, currency)`). `editingId` is the budget being edited: it may keep its own year and
 * currency, and may change any of the three to a pair that is free.
 */
export function checkBudget(
  input: { year: string; currency: string; amount: string },
  budgets: readonly BudgetRow[],
  editingId: string | null,
): BudgetCheck {
  const year = parseBudgetYear(input.year);
  if (!year.ok) return { ok: false, field: "year", message: year.message };

  const currency = BUDGET_CURRENCIES.find((c) => c === input.currency);
  if (!currency) return { ok: false, field: "currency", message: "Choose USD or CAD." };

  const amount = parseBudgetAmount(input.amount);
  if (!amount.ok) return { ok: false, field: "amount", message: amount.message };

  const taken = budgets.some(
    (b) => b.id !== editingId && b.year === year.value && b.currency === currency,
  );
  if (taken) {
    return {
      ok: false,
      field: "year",
      message: `A ${currency} budget for ${year.value} already exists. Edit it instead.`,
    };
  }

  return { ok: true, year: year.value, currency, amountCents: amount.value };
}
