import { describe, it, expect } from "vitest";
import { shouldOfferMarketingConsent } from "./offerRule";

describe("shouldOfferMarketingConsent", () => {
  it("does not offer the box to a contact with no email", () => {
    expect(shouldOfferMarketingConsent({ email: null, consentEmails: [] })).toBe(false);
    expect(shouldOfferMarketingConsent({ email: "   ", consentEmails: [] })).toBe(false);
  });

  it("offers it to a contact who never consented", () => {
    expect(shouldOfferMarketingConsent({ email: "a@x.com", consentEmails: [] })).toBe(true);
  });

  it("hides it when the contact consented for this email", () => {
    expect(shouldOfferMarketingConsent({ email: "a@x.com", consentEmails: ["a@x.com"] })).toBe(
      false,
    );
  });

  it("matches ignoring case and surrounding spaces", () => {
    expect(shouldOfferMarketingConsent({ email: " A@X.com ", consentEmails: ["a@x.COM"] })).toBe(
      false,
    );
  });

  it("offers it again when only an older email has a consent", () => {
    expect(shouldOfferMarketingConsent({ email: "new@x.com", consentEmails: ["old@x.com"] })).toBe(
      true,
    );
  });

  it("hides it when one of several consents matches", () => {
    expect(
      shouldOfferMarketingConsent({
        email: "b@x.com",
        consentEmails: ["old@x.com", "b@x.com", "other@x.com"],
      }),
    ).toBe(false);
  });
});
