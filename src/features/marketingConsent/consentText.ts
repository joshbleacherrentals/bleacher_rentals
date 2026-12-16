import type { QuoteLanguage } from "@/features/quotesAndBookings/pdf/quoteLanguage";

/**
 * The checkbox text. English is exactly as the request gives it; French (Canadian French) is the
 * translation the user asked for on 2026-12-16 (docs/specs/marketing-consent-plan.md D5). It lives
 * here and not in quoteStrings.ts because the stored proof must be the exact string. `null` would
 * mean "no text in this language": the box is not shown and no consent is stored for it.
 */
export const MARKETING_CONSENT_LABEL: Record<QuoteLanguage, string | null> = {
  en: "Yes, send me event planning tips, seating ideas and special offers from Bleacher Rentals by email. I can unsubscribe at any time.",
  fr: "Oui, envoyez-moi par courriel des conseils de planification d'événements, des idées d'aménagement des places assises et des offres spéciales de Bleacher Rentals. Je peux me désabonner en tout temps.",
};

export function marketingConsentLabel(language: QuoteLanguage): string | null {
  return MARKETING_CONSENT_LABEL[language];
}
