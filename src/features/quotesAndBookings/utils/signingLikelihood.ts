/**
 * The signing likelihood of a quote (`Events.signing_likelihood`): the salesperson's estimate, in
 * percent, that the client signs. A whole number from 0 to 100; null is "not set", the value of
 * every event until someone types one (docs/specs/signing-likelihood.md).
 */

export const SIGNING_LIKELIHOOD_ERROR = "Enter a whole number from 0 to 100";

/** The statuses on which the page shows and lets people change it (D8). */
export const SIGNING_LIKELIHOOD_STATUSES = ["draft", "quoted"] as const;

/** Whether the quote page draws the signing likelihood for a quote with this status. */
export function showsSigningLikelihood(status: string | null | undefined): boolean {
  return (SIGNING_LIKELIHOOD_STATUSES as readonly string[]).includes(status ?? "");
}

/** Whether `value` is something the database accepts: a whole number from 0 to 100. */
export function isSigningLikelihood(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100;
}

/**
 * Reads what was typed. Only digits count (after the spaces around them are cut), and the number
 * must be from 0 to 100: a fraction, a sign, an exponent, text and an empty string are refused, and
 * nothing is rounded or clamped. `007` reads as 7.
 */
export function parseSigningLikelihood(text: string): { ok: true; value: number } | { ok: false } {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return { ok: false };
  const value = Number(trimmed);
  return isSigningLikelihood(value) ? { ok: true, value } : { ok: false };
}

/** The value as the page writes it: `40%`, and a dash when it is not set. */
export function formatSigningLikelihood(value: number | null): string {
  return value == null ? "—" : `${value}%`;
}

/** The quick buttons in the popover: the values people pick most, shown as `0%` to `100%`. */
export const SIGNING_LIKELIHOOD_PRESETS = [0, 25, 50, 75, 100] as const;

/**
 * What the field holds after a click on − or + (`delta` is -1 or 1, and 10 times that with Shift).
 * It moves the typed number and stops at 0 and 100. With nothing usable in the field (empty,
 * text, a fraction, a sign, over 100) it starts from an end: 0 for +, 100 for −.
 */
export function stepSigningLikelihood(text: string, delta: number): string {
  const parsed = parseSigningLikelihood(text);
  if (!parsed.ok) return delta > 0 ? "0" : "100";
  return String(Math.min(100, Math.max(0, parsed.value + delta)));
}

/**
 * The number to write for what is typed in the field: the number when it is valid and not what is
 * stored already, otherwise null, meaning there is nothing to save. The popover uses it to save a
 * typed number when the window closes.
 */
export function typedSigningLikelihoodChange(text: string, stored: number | null): number | null {
  const parsed = parseSigningLikelihood(text);
  return parsed.ok && parsed.value !== stored ? parsed.value : null;
}

/**
 * What the popover's button shows. The page reads the value back from the local database, which
 * takes a moment after a write, so for that moment the value just saved here (`saved`, null when
 * nothing was saved) is shown instead of the page's `stored` one.
 */
export function shownSigningLikelihood(
  saved: { to: number | null } | null,
  stored: number | null,
): number | null {
  return saved ? saved.to : stored;
}

/** Whether the page has read back what was saved here, so the saved value may be let go. */
export function signingLikelihoodCaughtUp(
  saved: { to: number | null } | null,
  stored: number | null,
): boolean {
  return saved === null || saved.to === stored;
}
