import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import { isCanadianProvince } from "@/features/quotesAndBookings/utils/canadianTaxRates";
import { pickEventCurrency } from "@/features/quotesAndBookings/utils/eventCurrency";

/**
 * The currency of an event on the ROI tab.
 * docs/specs/accountant-roi-08-revenue-by-event-start.md §1 (R25) and §2.1; D48 of the plan, which
 * replaces D30.
 *
 * An event with a sales office is in the currency of that office (`pickEventCurrency`, as every
 * screen of the app: USD for an office that is not in the list). An event with none has its currency
 * read from the province of its address: a Canadian province or territory (the app's own
 * `isCanadianProvince`, the rule it already uses for an office with no QuickBooks currency) is CAD,
 * anything else, or no address, is USD. Pure: no I/O.
 */
export function roiEventCurrency(
  event: { sales_office_uuid: string | null; address_state_province: string | null },
  currencyByOfficeId: ReadonlyMap<string, Currency>,
): Currency {
  if (event.sales_office_uuid) {
    return pickEventCurrency(event.sales_office_uuid, currencyByOfficeId);
  }
  return isCanadianProvince(event.address_state_province) ? "CAD" : "USD";
}
