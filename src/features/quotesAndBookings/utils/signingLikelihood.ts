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
