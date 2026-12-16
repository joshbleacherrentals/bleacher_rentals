import type { QuoteLanguage } from "@/features/quotesAndBookings/pdf/quoteLanguage";

export type SignRequestBody = {
  eventId: string;
  termsAndConditionsUuid: string;
  signerName: string;
  expectedContractHash: string;
  /** Present only when the customer was shown the box and ticked it. */
  marketingConsent?: { language: QuoteLanguage };
};

/**
 * The request the Approve & Sign tab sends. The consent key exists only when the box was shown
 * AND ticked; an untick, or a box that was never shown, sends nothing. The text is never sent:
 * the server builds it. See docs/specs/marketing-consent-plan.md D6, D15.
 */
export function buildSignBody(args: {
  eventId: string;
  termsAndConditionsUuid: string;
  signerName: string;
  expectedContractHash: string;
  language: QuoteLanguage;
  offered: boolean;
  ticked: boolean;
}): SignRequestBody {
  const body: SignRequestBody = {
    eventId: args.eventId,
    termsAndConditionsUuid: args.termsAndConditionsUuid,
    signerName: args.signerName,
    expectedContractHash: args.expectedContractHash,
  };
  if (args.offered && args.ticked) body.marketingConsent = { language: args.language };
  return body;
}
