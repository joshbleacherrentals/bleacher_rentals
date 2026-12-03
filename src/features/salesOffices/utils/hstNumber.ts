/**
 * The HST number of a sales office (docs/specs/sales-office-hst-number.md §4): 9 digits, 2 uppercase
 * letters, 4 digits, for example 123456789RT0001. The same rule the vendor's HST field has, and the
 * same one the database checks (`SalesOffices_hst_number_check`).
 */
export const HST_NUMBER_PATTERN = /^\d{9}[A-Z]{2}\d{4}$/;

/** Trims and upper-cases; an empty result is null (no number). It does not repair a wrong number. */
export function normalizeHstNumber(raw: string | null | undefined): string | null {
  const value = raw?.trim().toUpperCase();
  return value ? value : null;
}

/** True for null (no number) and for a value that matches the pattern. */
export function isValidHstNumber(value: string | null): boolean {
  return value === null || HST_NUMBER_PATTERN.test(value);
}

/**
 * What the office form shows when it refuses to save: null when the field is empty or holds a valid
 * number (typed in any case, with spaces around it), otherwise the title and text of the error
 * toast. The texts are the vendor form's own.
 */
export function hstNumberError(raw: string): { title: string; message: string } | null {
  if (isValidHstNumber(normalizeHstNumber(raw))) return null;
  return {
    title: "Invalid HST number",
    message: "HST must be 9 digits, 2 letters, then 4 digits (e.g. 123456789RT0001)",
  };
}

/** The starting text of the form's field: the office's stored number, or empty. */
export function hstNumberFieldValue(
  office: { hst_number: string | null } | null | undefined,
): string {
  return office?.hst_number ?? "";
}
