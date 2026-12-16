import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeFakeSupabase } from "@/features/marketingConsent/server/fakeSupabase";

let handlers: Parameters<typeof makeFakeSupabase>[0] = {};
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => makeFakeSupabase(handlers).client,
}));

import { GET } from "./route";

const call = async () => {
  const res = await GET({} as never, { params: Promise.resolve({ eventId: "e1" }) });
  return res.json();
};

beforeEach(() => {
  const contact = { id: "c1", email: "a@x.com", deleted: false };
  handlers = {
    Events: (s) =>
      s.cols?.includes("terms_and_conditions_uuid") && !s.cols.includes("Contacts!")
        ? { data: { terms_and_conditions_uuid: "t1" }, error: null }
        : { data: { Contacts: contact, financeContact: null }, error: null },
    TermsAndConditions: () => ({ data: { html_content: "<p>terms</p>" }, error: null }),
    ContractSignatures: () => ({ data: null, error: null }),
    MarketingConsents: () => ({ data: [], error: null }),
  };
});

describe("GET /api/contracts/[eventId]", () => {
  it("says the box is offered for a contact with no consent", async () => {
    const body = await call();
    expect(body.marketingConsentOffered).toBe(true);
  });

  it("says it is not offered when the contact consented for the current email", async () => {
    handlers.MarketingConsents = () => ({ data: [{ email: "A@x.com" }], error: null });
    expect((await call()).marketingConsentOffered).toBe(false);
  });

  it("says it is not offered when a query errors", async () => {
    handlers.MarketingConsents = () => ({ data: null, error: { message: "x" } });
    expect((await call()).marketingConsentOffered).toBe(false);
  });

  it("returns no email and no consent row", async () => {
    const text = JSON.stringify(await call());
    expect(text).not.toContain("a@x.com");
    expect(text).not.toContain("consent_text");
  });

  it("says not offered when the event has no contract template", async () => {
    handlers.Events = () => ({ data: { terms_and_conditions_uuid: null }, error: null });
    expect((await call()).marketingConsentOffered).toBe(false);
  });
});
