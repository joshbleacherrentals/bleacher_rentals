import type { QuoteLanguage } from "@/features/quotesAndBookings/pdf/quoteLanguage";

/**
 * The checkbox text, exactly as the request gives it. It lives here and not in quoteStrings.ts
 * because quoteStrings demands both languages and the French text is not written yet: the user
 * supplies it (docs/specs/marketing-consent-plan.md D5), so none is invented. `null` means "no
 * text in this language": the box is not shown and no consent is stored for it.
 */
export const MARKETING_CONSENT_LABEL: Record<QuoteLanguage, string | null> = {
  en: "Yes, send me event planning tips, seating ideas and special offers from Bleacher Rentals by email. I can unsubscribe at any time.",
  fr: null,
};

export function marketingConsentLabel(language: QuoteLanguage): string | null {
  return MARKETING_CONSENT_LABEL[language];
}
