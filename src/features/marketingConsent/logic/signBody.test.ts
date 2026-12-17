import { describe, it, expect } from "vitest";
import { buildSignBody } from "./signBody";

const base = {
  eventId: "e1",
  termsAndConditionsUuid: "t1",
  signerName: "Ann Lee",
  expectedContractHash: "h1",
  language: "en" as const,
};

describe("buildSignBody", () => {
  it("sends no marketingConsent key when the box was not ticked", () => {
    const body = buildSignBody({ ...base, offered: true, ticked: false });
    expect("marketingConsent" in body).toBe(false);
  });

  it("sends no marketingConsent key when the box was never shown", () => {
    const body = buildSignBody({ ...base, offered: false, ticked: true });
    expect("marketingConsent" in body).toBe(false);
    expect("marketingConsent" in buildSignBody({ ...base, offered: false, ticked: false })).toBe(
      false,
    );
  });

  it("sends only the language when the box was shown and ticked", () => {
    const body = buildSignBody({ ...base, language: "fr", offered: true, ticked: true });
    expect(body.marketingConsent).toEqual({ language: "fr" });
  });

  it("keeps the signing fields untouched", () => {
    const body = buildSignBody({ ...base, offered: true, ticked: true });
    expect(body).toMatchObject({
      eventId: "e1",
      termsAndConditionsUuid: "t1",
      signerName: "Ann Lee",
      expectedContractHash: "h1",
    });
  });
});
