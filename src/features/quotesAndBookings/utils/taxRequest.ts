import type { AddressFields } from "../types/quoteTypes";
import { isCanadianProvince } from "./canadianTaxRates";

/** Which way a sales office and event address disagree on country. */
export type CountryMismatch = "cad-office-us-address" | "usd-office-ca-address" | null;

/** What the form should do about the tax rate, given what it knows right now. */
export type TaxRequestPlan =
  /** Nothing to ask: no office, no address, or an office without a QuickBooks connection. */
  | { kind: "idle" }
  /** The offices are still coming from the local database, so the rate is still to come. */
  | { kind: "waiting-for-offices" }
  /** The office and the address are in different countries: the tax is not calculated. */
  | { kind: "country-mismatch"; mismatch: Exclude<CountryMismatch, null> }
  /** Ask QuickBooks. */
  | { kind: "request"; connectionId: string };

type PlanInput = {
  salesOfficeId: string | null;
  address: AddressFields | null;
  officesLoading: boolean;
  offices: { id: string; quickbookUuid: string | null; stateProvince: string | null }[];
};

/**
 * Decides whether the tax rate must be asked for. Until the offices are loaded it is not known
 * whether this office has a QuickBooks connection, so the answer is "wait", not "nothing to ask":
 * the latter would let a Save through with no tax.
 */
export function planTaxRequest(input: PlanInput): TaxRequestPlan {
  const { salesOfficeId, address, officesLoading, offices } = input;
  if (!salesOfficeId || !address) return { kind: "idle" };
  if (officesLoading) return { kind: "waiting-for-offices" };

  const office = offices.find((o) => o.id === salesOfficeId);
  if (!office?.quickbookUuid) return { kind: "idle" };
  if (!address.street && !address.city && !address.stateProvince) return { kind: "idle" };

  // Tax follows place of supply, so a Canadian event address uses Canadian rates even from a US
  // office. But the quote is billed in the office's currency and lands in that office's QBO file,
  // so a cross-border pairing is a data-entry mistake rather than something to silently price.
  const officeIsCanadian = isCanadianProvince(office.stateProvince);
  const eventIsCanadian = isCanadianProvince(address.stateProvince);
  if (address.stateProvince && officeIsCanadian !== eventIsCanadian) {
    return {
      kind: "country-mismatch",
      mismatch: officeIsCanadian ? "cad-office-us-address" : "usd-office-ca-address",
    };
  }

  return { kind: "request", connectionId: office.quickbookUuid };
}

type ScheduleInput<T> = {
  /** Wait this long before asking, so typing in the form does not send a request per key. */
  delayMs: number;
  /** The request; a null answer is a failure. */
  ask: () => Promise<T | null>;
  onRate: (rate: T) => void;
  onFailure: () => void;
  /** After the answer, rate or failure: the request is over. Not called when cancelled. */
  onSettled: () => void;
};

/**
 * Asks for the rate after a delay. The returned function cancels it: a cancelled request writes
 * nothing, not even `onSettled`, because whatever replaced it owns the loading state now.
 */
export function scheduleTaxRequest<T>(input: ScheduleInput<T>): () => void {
  let cancelled = false;
  const timer = setTimeout(async () => {
    try {
      const rate = await input.ask();
      if (cancelled) return;
      if (rate) input.onRate(rate);
      else input.onFailure();
    } catch (e) {
      if (cancelled) return;
      console.error("Auto-tax fetch failed:", e);
      input.onFailure();
    }
    input.onSettled();
  }, input.delayMs);

  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}
