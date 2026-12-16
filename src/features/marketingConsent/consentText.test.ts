import { describe, it, expect } from "vitest";
import { MARKETING_CONSENT_LABEL, marketingConsentLabel } from "./consentText";

describe("marketing consent label", () => {
  it("is the exact English text of the request", () => {
    expect(MARKETING_CONSENT_LABEL.en).toBe(
      "Yes, send me event planning tips, seating ideas and special offers from Bleacher Rentals by email. I can unsubscribe at any time.",
    );
  });

  it("has no French text yet (the user supplies it), so none is invented", () => {
    expect(marketingConsentLabel("fr")).toBeNull();
  });

  it("returns the English label for en", () => {
    expect(marketingConsentLabel("en")).toBe(MARKETING_CONSENT_LABEL.en);
  });
});
