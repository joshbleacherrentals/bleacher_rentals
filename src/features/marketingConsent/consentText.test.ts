import { describe, it, expect } from "vitest";
import { MARKETING_CONSENT_LABEL, marketingConsentLabel } from "./consentText";

describe("marketing consent label", () => {
  it("is the exact English text of the request", () => {
    expect(MARKETING_CONSENT_LABEL.en).toBe(
      "Yes, send me event planning tips, seating ideas and special offers from Bleacher Rentals by email. I can unsubscribe at any time.",
    );
  });

  it("has the French text (Canadian French) for a customer who chose French", () => {
    expect(MARKETING_CONSENT_LABEL.fr).toBe(
      "Oui, envoyez-moi par courriel des conseils de planification d'événements, des idées d'aménagement des places assises et des offres spéciales de Bleacher Rentals. Je peux me désabonner en tout temps.",
    );
    expect(marketingConsentLabel("fr")).toBe(MARKETING_CONSENT_LABEL.fr);
  });

  it("returns the English label for en", () => {
    expect(marketingConsentLabel("en")).toBe(MARKETING_CONSENT_LABEL.en);
  });
});
