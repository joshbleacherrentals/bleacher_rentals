import type { CategoryOption, Currency, PartRow } from "./partRows";

// docs/specs/parts-inventory-page.md §3.5 and §3.6: what a person types in the part window and the
// category window, turned into what is written, with the messages of the refusals. Pure functions.

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

export type PartFormValues = {
  zoneId: string | null;
  driverId: string | null;
  categoryId: string | null;
  description: string;
  /** What is typed. */
  quantity: string;
  currency: Currency;
  /** What is typed. */
  unitCost: string;
  notes: string;
};

/** What is written for a part: the form after it has been checked and read. */
export type PartWrite = {
  zoneId: string;
  driverId: string | null;
  categoryId: string;
  description: string | null;
  quantity: number;
  unitCostCents: number | null;
  currency: Currency;
  notes: string | null;
};

/** Both columns are 32-bit integers: 2,147,483,647 pieces, or 2,147,483,647 cents. */
export const QUANTITY_MAX = 2147483647;
export const UNIT_COST_MAX_CENTS = 2147483647;

const QUANTITY_MESSAGE = "Quantity: type a whole number, 0 or more";
const UNIT_COST_FORMAT_MESSAGE =
  "Unit Cost: type dollars and cents with a dot, for example 134.60 (no $, commas or minus sign)";

const WHOLE_NUMBER = /^\d+$/;
const DOLLARS_AND_CENTS = /^(\d+)(?:\.(\d{1,2}))?$/;

/** The quantity, from the text: digits only, 0 or more, at most 2,147,483,647. */
export function parseQuantity(text: string): Parsed<number> {
  const trimmed = text.trim();
  if (!WHOLE_NUMBER.test(trimmed)) return { ok: false, message: QUANTITY_MESSAGE };
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value > QUANTITY_MAX) {
    return { ok: false, message: QUANTITY_MESSAGE };
  }
  return { ok: true, value };
}

/**
 * The unit cost in cents, from the text: floating point would turn 19.99 into 1998.9999999999998.
 * An empty text is null (unknown, not zero); `0` and `0.00` are a value. Anything else, and anything
 * above the column's largest value, is refused with a message.
 */
export function parseUnitCost(text: string): Parsed<number | null> {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: true, value: null };
  const match = DOLLARS_AND_CENTS.exec(trimmed);
  if (!match) return { ok: false, message: UNIT_COST_FORMAT_MESSAGE };
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents > UNIT_COST_MAX_CENTS) {
    return {
      ok: false,
      message: `Unit Cost: the largest value is ${formatUnitCostInput(UNIT_COST_MAX_CENTS)}`,
    };
  }
  return { ok: true, value: cents };
}

/** Cents back into the text of the input, always with two decimals: 13460 -> "134.60". */
export function formatUnitCostInput(cents: number | null): string {
  if (cents == null) return "";
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

/** A new part: nothing chosen, in USD. */
export function emptyPartForm(): PartFormValues {
  return {
    zoneId: null,
    driverId: null,
    categoryId: null,
    description: "",
    quantity: "",
    currency: "USD",
    unitCost: "",
    notes: "",
  };
}

/** The form of an existing part, from the row the window opened with. */
export function formFromRow(row: PartRow): PartFormValues {
  return {
    zoneId: row.zoneId,
    driverId: row.driverId,
    categoryId: row.categoryId,
    description: row.description ?? "",
    quantity: String(row.quantity),
    currency: row.currency,
    unitCost: formatUnitCostInput(row.unitCostCents),
    notes: row.notes ?? "",
  };
}

/**
 * The reasons the form cannot be saved yet, one text each: a missing Zone, Category or Quantity, and
 * the message of a Quantity or a Unit Cost that cannot be read. Empty when it can be saved.
 */
export function partFormErrors(values: PartFormValues): string[] {
  const errors: string[] = [];
  if (!values.zoneId) errors.push("Missing: Zone");
  if (!values.categoryId) errors.push("Missing: Category");
  if (values.quantity.trim() === "") {
    errors.push("Missing: Quantity");
  } else {
    const quantity = parseQuantity(values.quantity);
    if (!quantity.ok) errors.push(quantity.message);
  }
  const unitCost = parseUnitCost(values.unitCost);
  if (!unitCost.ok) errors.push(unitCost.message);
  return errors;
}

/**
 * The line "Total Cost" of the window: quantity times unit cost in whole cents, null while either
 * is empty or cannot be read.
 */
export function formTotalCents(values: PartFormValues): bigint | null {
  const quantity = parseQuantity(values.quantity);
  const unitCost = parseUnitCost(values.unitCost);
  if (!quantity.ok || !unitCost.ok || unitCost.value == null) return null;
  return BigInt(quantity.value) * BigInt(unitCost.value);
}

/** What Save writes: texts trimmed, an empty Description or Notes as null; null while it cannot. */
export function formToWrite(values: PartFormValues): PartWrite | null {
  if (partFormErrors(values).length > 0) return null;
  const quantity = parseQuantity(values.quantity);
  const unitCost = parseUnitCost(values.unitCost);
  if (!quantity.ok || !unitCost.ok || !values.zoneId || !values.categoryId) return null;
  return {
    zoneId: values.zoneId,
    driverId: values.driverId,
    categoryId: values.categoryId,
    description: values.description.trim() || null,
    quantity: quantity.value,
    unitCostCents: unitCost.value,
    currency: values.currency,
    notes: values.notes.trim() || null,
  };
}

/**
 * The name check of the category window, before anything is written: trimmed, not empty, and not
 * the name of another category with the case ignored (the switched-off ones count too). The
 * category being edited does not count against itself, so a change of case alone is allowed.
 */
export function checkCategoryName(
  name: string,
  categories: readonly CategoryOption[],
  editingId: string | null,
): Parsed<string> {
  const trimmed = name.trim();
  if (trimmed === "") return { ok: false, message: "Enter a category name" };
  const key = trimmed.toLowerCase();
  const same = categories.find((c) => c.id !== editingId && c.name.trim().toLowerCase() === key);
  if (same) return { ok: false, message: `Already in the list as "${same.name}"` };
  return { ok: true, value: trimmed };
}
