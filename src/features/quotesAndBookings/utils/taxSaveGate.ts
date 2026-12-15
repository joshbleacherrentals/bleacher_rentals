import type { CountryMismatch } from "../hooks/useAutoTax";

/**
 * Why a quote may not be saved yet, because its tax is not known.
 *
 * Saving before the QuickBooks rate has arrived writes `tax_percent` empty and `tax_amount_cents` 0,
 * and the client is billed with no tax. So Save waits for one of three ways out: the rate loads
 * (a rate of 0% is a loaded rate), the user retries after a failure, or the user types the tax.
 *
 * When no request is made at all (no sales office, no address, an office without a QuickBooks
 * connection) nothing is loading and nothing failed, so there is no block: that is the draft that
 * has nothing to price yet.
 */
export type TaxSaveBlock = "loading" | "error" | "country" | null;

export function getTaxSaveBlock(input: {
  /** A rate is being fetched (`taxLoading` in the quote store). */
  loading: boolean;
  /** The last QuickBooks request failed or gave no tax. */
  qboError: boolean;
  countryMismatch: CountryMismatch;
  /** The tax typed by hand; null means the tax is the rate's. A typed 0 counts. */
  taxOverrideCents: number | null;
}): TaxSaveBlock {
  if (input.taxOverrideCents !== null) return null;
  if (input.loading) return "loading";
  if (input.qboError) return "error";
  if (input.countryMismatch) return "country";
  return null;
}

/** The line shown next to the disabled buttons, and in the toast if a save is tried anyway. */
export function taxBlockMessage(block: TaxSaveBlock): string | null {
  switch (block) {
    case "loading":
      return "Loading tax…";
    case "error":
      return "The tax could not be loaded from QuickBooks. Retry, or type the tax by hand.";
    case "country":
      return "The tax cannot be calculated for this office and address. Type the tax by hand, or pick an office in the same country.";
    default:
      return null;
  }
}
