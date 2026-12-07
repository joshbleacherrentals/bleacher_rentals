import { currencySymbol } from "@/features/quotesAndBookings/utils/formatMoney";

// docs/specs/parts-inventory-page.md §3.2 to §3.4 and §5: what a row of the table is, how the rows
// are ordered and searched, and how the totals are worked out. Pure functions, no React.

export type Currency = "USD" | "CAD";

export type PartRow = {
  id: string;
  zoneId: string | null;
  zoneName: string | null;
  driverId: string | null;
  /** "First Last"; null when nobody holds the part. */
  driverName: string | null;
  /** True when a driver is set but has no linked user, so no name. */
  driverHasNoUser: boolean;
  categoryId: string | null;
  categoryName: string | null;
  description: string | null;
  quantity: number;
  /** Null: the cost is unknown, which is not zero. */
  unitCostCents: number | null;
  currency: Currency;
  notes: string | null;
  createdAt: string | null;
};

export type CategoryOption = { id: string; name: string; isActive: boolean };

export type PartsTotals = {
  quantity: number;
  /** Only the currencies that have a row with a unit cost. */
  costCents: Partial<Record<Currency, bigint>>;
  rowsWithoutCost: number;
};

/** What the local query returns for one part, before it is turned into a `PartRow`. */
export type PartQueryRow = {
  id: string;
  zoneId: string | null;
  zoneName: string | null;
  driverId: string | null;
  driverFirstName: string | null;
  driverLastName: string | null;
  driverUserId: string | null;
  categoryId: string | null;
  categoryName: string | null;
  description: string | null;
  quantity: number | null;
  unitCostCents: number | null;
  currency: string | null;
  notes: string | null;
  createdAt: string | null;
};

/** A zone as the Zone select needs it. */
export type ZoneOption = { id: string; name: string | null };

/** An active driver that has a user, as the Driver select needs it. */
export type DriverOption = { id: string; firstName: string | null; lastName: string | null };

/** What the local query returns for one category. */
export type CategoryQueryRow = { id: string; name: string | null; is_active: number | null };

/** One choice of a select: the id that is stored and the text that is shown. */
export type SelectOption = { value: string; label: string };

const UNNAMED_DRIVER = "Unnamed driver";

/** "First Last" from the two name columns; null when both are empty. */
function joinName(first: string | null, last: string | null): string | null {
  const name = [first, last]
    .map((part) => (part ?? "").trim())
    .filter(Boolean)
    .join(" ");
  return name === "" ? null : name;
}

/** Turns one result row of the parts query into a row of the table. */
export function toPartRow(raw: PartQueryRow): PartRow {
  const driverName = raw.driverId ? joinName(raw.driverFirstName, raw.driverLastName) : null;
  return {
    id: raw.id,
    zoneId: raw.zoneId,
    zoneName: raw.zoneName,
    driverId: raw.driverId,
    driverName,
    driverHasNoUser: raw.driverId != null && raw.driverUserId == null,
    categoryId: raw.categoryId,
    categoryName: raw.categoryName,
    description: raw.description,
    quantity: raw.quantity ?? 0,
    unitCostCents: raw.unitCostCents,
    currency: raw.currency === "CAD" ? "CAD" : "USD",
    notes: raw.notes,
    createdAt: raw.createdAt,
  };
}

/**
 * The driver as the table writes it: the name, "Unnamed driver" for a driver with no linked user,
 * and an empty text when nobody holds the part (the table draws a dash for it).
 */
export function partDriverLabel(row: PartRow): string {
  if (row.driverName) return row.driverName;
  if (row.driverHasNoUser) return UNNAMED_DRIVER;
  return "";
}

/** Case ignored, "Zone 2" before "Zone 10"; an empty text sorts before any other. */
function compareText(a: string | null, b: string | null): number {
  return (a ?? "").localeCompare(b ?? "", undefined, { sensitivity: "base", numeric: true });
}

/**
 * The fixed order of the table (D9): zone, then driver (a part nobody holds first), then category,
 * then description (an empty one first), then `created_at` with the oldest first, then the id so
 * two calls always give the same list. Returns a new list.
 */
export function orderParts(rows: readonly PartRow[]): PartRow[] {
  return [...rows].sort(
    (a, b) =>
      compareText(a.zoneName, b.zoneName) ||
      compareText(partDriverLabel(a), partDriverLabel(b)) ||
      compareText(a.categoryName, b.categoryName) ||
      compareText(a.description, b.description) ||
      (a.createdAt ?? "").localeCompare(b.createdAt ?? "") ||
      a.id.localeCompare(b.id),
  );
}

/**
 * The search (D8): the text is split on spaces and a row matches when every word is somewhere in its
 * category, description, driver, zone and notes, with the case ignored. Quantity and unit cost are
 * not searched. An empty search keeps every row.
 */
export function filterParts(rows: readonly PartRow[], search: string): PartRow[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...rows];
  return rows.filter((row) => {
    const haystack = [
      row.categoryName,
      row.description,
      partDriverLabel(row),
      row.zoneName,
      row.notes,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/** Quantity times unit cost, in whole cents; null when the unit cost is empty. Never a float. */
export function rowTotalCents(row: PartRow): bigint | null {
  if (row.unitCostCents == null) return null;
  return BigInt(row.quantity) * BigInt(row.unitCostCents);
}

/**
 * The row under the table (D7): the quantity of every row, and the cost of the rows that have a unit
 * cost, one sum per currency. Rows with no unit cost are counted apart.
 */
export function totalsOf(rows: readonly PartRow[]): PartsTotals {
  const totals: PartsTotals = { quantity: 0, costCents: {}, rowsWithoutCost: 0 };
  for (const row of rows) {
    totals.quantity += row.quantity;
    const cents = rowTotalCents(row);
    if (cents == null) {
      totals.rowsWithoutCost += 1;
      continue;
    }
    totals.costCents[row.currency] = (totals.costCents[row.currency] ?? BigInt(0)) + cents;
  }
  return totals;
}

/**
 * Cents as text with the symbol and separators of `formatMoney` ("$269.20", "C$1,234.56"), from a
 * `bigint`, so an amount above 2 to the power 53 keeps every cent.
 */
export function formatCentsBig(cents: bigint, currency: Currency): string {
  const negative = cents < BigInt(0);
  const abs = negative ? -cents : cents;
  const whole = (abs / BigInt(100)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fraction = (abs % BigInt(100)).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${currencySymbol(currency)}${whole}.${fraction}`;
}

/** The cost lines of the totals row: USD first, then CAD, only for a currency that has a sum. */
export function totalsCostLines(totals: PartsTotals): string[] {
  const lines: string[] = [];
  for (const currency of ["USD", "CAD"] as const) {
    const cents = totals.costCents[currency];
    if (cents !== undefined) lines.push(formatCentsBig(cents, currency));
  }
  return lines;
}

/** The line under the totals about the rows left out of the cost; null when there are none. */
export function noCostNote(rowsWithoutCost: number): string | null {
  if (rowsWithoutCost <= 0) return null;
  return rowsWithoutCost === 1
    ? "1 part has no unit cost and is not in the cost total"
    : `${rowsWithoutCost} parts have no unit cost and are not in the cost total`;
}

/** Reads a category row of the local database; a switched-off one has `is_active` 0. */
export function toCategoryOption(raw: CategoryQueryRow): CategoryOption {
  return { id: raw.id, name: raw.name ?? "", isActive: raw.is_active === 1 };
}

/** The categories the list offers (D5): the active ones, A to Z with the case ignored. */
export function activeCategories(all: readonly CategoryOption[]): CategoryOption[] {
  return all.filter((c) => c.isActive).sort((a, b) => compareText(a.name, b.name));
}

/** Every zone, A to Z with the case ignored. */
export function zoneSelectOptions(zones: readonly ZoneOption[]): SelectOption[] {
  return zones
    .map((z) => ({ value: z.id, label: z.name ?? "" }))
    .sort((a, b) => compareText(a.label, b.label));
}

/**
 * The active drivers as "First Last", A to Z (D6). A driver with no name is left out. `selected` is
 * the driver of the part being edited: when that driver is not in the list (no longer active) the
 * select must still show them, so they are added.
 */
export function driverSelectOptions(
  drivers: readonly DriverOption[],
  selected: { id: string; label: string } | null,
): SelectOption[] {
  const options: SelectOption[] = [];
  for (const driver of drivers) {
    const label = joinName(driver.firstName, driver.lastName);
    if (label) options.push({ value: driver.id, label });
  }
  if (selected && !options.some((o) => o.value === selected.id)) {
    options.push({ value: selected.id, label: selected.label });
  }
  return options.sort((a, b) => compareText(a.label, b.label));
}
