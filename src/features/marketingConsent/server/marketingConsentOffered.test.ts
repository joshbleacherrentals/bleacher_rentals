import { describe, it, expect } from "vitest";
import { makeFakeSupabase } from "./fakeSupabase";
import { marketingConsentOffered } from "./marketingConsentOffered";

type C = { id: string; email: string | null; deleted: boolean } | null;
function setup(opts: {
  contact?: C;
  finance?: C;
  consents?: { email: string }[] | null;
  consentError?: boolean;
  eventError?: boolean;
}) {
  const reads: string[] = [];
  const { client } = makeFakeSupabase({
    Events: () =>
      opts.eventError
        ? { data: null, error: { message: "boom" } }
        : {
            data: { Contacts: opts.contact ?? null, financeContact: opts.finance ?? null },
            error: null,
          },
    MarketingConsents: (s) => {
      reads.push(String(s.filters["contact_uuid"]));
      return opts.consentError
        ? { data: null, error: { message: "boom" } }
        : { data: opts.consents ?? [], error: null };
    },
  });
  return { client, reads };
}
const contact = { id: "c1", email: "a@x.com", deleted: false };

describe("marketingConsentOffered", () => {
  it("is true for a contact with no consent", async () => {
    expect(await marketingConsentOffered(setup({ contact }).client, "e1")).toBe(true);
  });
  it("is false with a consent for the current email", async () => {
    expect(
      await marketingConsentOffered(
        setup({ contact, consents: [{ email: "A@x.com" }] }).client,
        "e1",
      ),
    ).toBe(false);
  });
  it("is true with a consent for an older email", async () => {
    expect(
      await marketingConsentOffered(
        setup({ contact, consents: [{ email: "old@x.com" }] }).client,
        "e1",
      ),
    ).toBe(true);
  });
  it("is false when the contact has no email", async () => {
    expect(
      await marketingConsentOffered(setup({ contact: { ...contact, email: null } }).client, "e1"),
    ).toBe(false);
  });
  it("is false for a deleted contact", async () => {
    expect(
      await marketingConsentOffered(setup({ contact: { ...contact, deleted: true } }).client, "e1"),
    ).toBe(false);
  });
  it("is false when a query fails", async () => {
    expect(await marketingConsentOffered(setup({ contact, consentError: true }).client, "e1")).toBe(
      false,
    );
    expect(await marketingConsentOffered(setup({ contact, eventError: true }).client, "e1")).toBe(
      false,
    );
  });
  it("uses the finance contact when the event has one", async () => {
    const finance = { id: "f1", email: "fin@x.com", deleted: false };
    const s = setup({ contact, finance, consents: [{ email: "fin@x.com" }] });
    expect(await marketingConsentOffered(s.client, "e1")).toBe(false);
    expect(s.reads).toEqual(["f1"]);
  });
});
