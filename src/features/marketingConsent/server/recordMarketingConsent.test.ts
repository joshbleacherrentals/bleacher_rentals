import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeFakeSupabase } from "./fakeSupabase";
import { recordMarketingConsent } from "./recordMarketingConsent";
import { MARKETING_CONSENT_LABEL } from "../consentText";

type C = { id: string; email: string | null; deleted: boolean } | null;

const OFFICE = {
  name: "Bleacher Rentals",
  phone: "800-436-0416",
  Addresses: { street: "2454 Nixon Road, Simcoe, ON, Canada", zip_postal: "N3Y 4K6" },
};

function setup(
  opts: {
    contact?: C;
    finance?: C;
    consents?: { email: string }[];
    office?: typeof OFFICE | null;
    insertError?: boolean;
  } = {},
) {
  const contact =
    opts.contact === undefined ? { id: "c1", email: "a@x.com", deleted: false } : opts.contact;
  return makeFakeSupabase({
    Events: (s) =>
      s.cols?.includes("Contacts!")
        ? { data: { Contacts: contact, financeContact: opts.finance ?? null }, error: null }
        : { data: { sales_office_uuid: opts.office === null ? null : "o1" }, error: null },
    SalesOffices: () => ({ data: opts.office === undefined ? OFFICE : opts.office, error: null }),
    MarketingConsents: (s) =>
      s.op === "insert"
        ? { data: null, error: opts.insertError ? { message: "dup" } : null }
        : { data: opts.consents ?? [], error: null },
  });
}

const input = (marketingConsent: unknown) => ({
  eventId: "e1",
  signatureId: "sig-1",
  marketingConsent,
});

describe("recordMarketingConsent", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("stores one row with every field, built from the database and the code", async () => {
    const { client, writes } = setup();
    const result = await recordMarketingConsent(client, input({ language: "en" }));
    expect(result).toEqual({ stored: true });
    expect(writes).toHaveLength(1);
    expect(writes[0]).toEqual({
      table: "MarketingConsents",
      op: "insert",
      payload: {
        contact_uuid: "c1",
        email: "a@x.com",
        event_uuid: "e1",
        contract_signature_uuid: "sig-1",
        language: "en",
        consent_text: MARKETING_CONSENT_LABEL.en,
        sender_line:
          "Bleacher Rentals, 2454 Nixon Road, Simcoe, ON, Canada, N3Y 4K6 · 800-436-0416 · bleacherrentals.com",
      },
    });
  });

  it("stores no IP address or user agent", async () => {
    const { client, writes } = setup();
    await recordMarketingConsent(client, input({ language: "en" }));
    expect(Object.keys(writes[0]!.payload as object)).not.toEqual(
      expect.arrayContaining(["ip", "user_agent"]),
    );
  });

  it("stores nothing when the box was not ticked (no key)", async () => {
    const { client, writes } = setup();
    expect(await recordMarketingConsent(client, input(undefined))).toEqual({
      stored: false,
      reason: "not_ticked",
    });
    expect(writes).toHaveLength(0);
  });

  it("ignores a contact, email or text sent in the body", async () => {
    const { client, writes } = setup();
    await recordMarketingConsent(
      client,
      input({
        language: "en",
        contact_uuid: "evil",
        email: "evil@x.com",
        consentText: "evil",
        senderLine: "evil",
      }),
    );
    const p = writes[0]!.payload as Record<string, string>;
    expect(p.contact_uuid).toBe("c1");
    expect(p.email).toBe("a@x.com");
    expect(p.consent_text).toBe(MARKETING_CONSENT_LABEL.en);
    expect(p.sender_line).not.toContain("evil");
  });

  it("stores nothing for an invalid language", async () => {
    const { client, writes } = setup();
    for (const language of ["de", "", 5, undefined]) {
      expect((await recordMarketingConsent(client, input({ language }))).stored).toBe(false);
    }
    expect((await recordMarketingConsent(client, input("en"))).stored).toBe(false);
    expect(writes).toHaveLength(0);
  });

  it("stores the French text when the customer saw the page in French", async () => {
    const { client, writes } = setup();
    expect(await recordMarketingConsent(client, input({ language: "fr" }))).toEqual({
      stored: true,
    });
    expect(writes[0]!.payload).toMatchObject({
      language: "fr",
      consent_text: MARKETING_CONSENT_LABEL.fr,
    });
  });

  it("stores nothing when the contact already consented for the current email", async () => {
    const { client, writes } = setup({ consents: [{ email: "A@x.com" }] });
    expect((await recordMarketingConsent(client, input({ language: "en" }))).stored).toBe(false);
    expect(writes).toHaveLength(0);
  });

  it("stores a row when the only consent is for an older email", async () => {
    const { client, writes } = setup({ consents: [{ email: "old@x.com" }] });
    expect((await recordMarketingConsent(client, input({ language: "en" }))).stored).toBe(true);
    expect(writes).toHaveLength(1);
  });

  it("stores nothing for a contact with no email or a deleted contact", async () => {
    for (const contact of [
      { id: "c1", email: null, deleted: false },
      { id: "c1", email: "  ", deleted: false },
      { id: "c1", email: "a@x.com", deleted: true },
      null,
    ]) {
      const { client, writes } = setup({ contact });
      expect((await recordMarketingConsent(client, input({ language: "en" }))).stored).toBe(false);
      expect(writes).toHaveLength(0);
    }
  });

  it("records the finance contact and their email when the event has one", async () => {
    const { client, writes } = setup({ finance: { id: "f1", email: "fin@x.com", deleted: false } });
    await recordMarketingConsent(client, input({ language: "en" }));
    expect(writes[0]!.payload).toMatchObject({ contact_uuid: "f1", email: "fin@x.com" });
  });

  it("falls back to the plain name and website when the event has no office", async () => {
    const { client, writes } = setup({ office: null });
    await recordMarketingConsent(client, input({ language: "en" }));
    expect(writes[0]!.payload).toMatchObject({
      sender_line: "Bleacher Rentals · bleacherrentals.com",
    });
  });

  it("does not throw when the insert fails (a repeated request): logs and reports not stored", async () => {
    const { client } = setup({ insertError: true });
    const result = await recordMarketingConsent(client, input({ language: "en" }));
    expect(result.stored).toBe(false);
    expect(console.error).toHaveBeenCalled();
  });

  it("never throws, even when a read blows up", async () => {
    const client = {
      from: () => {
        throw new Error("down");
      },
    } as never;
    expect((await recordMarketingConsent(client, input({ language: "en" }))).stored).toBe(false);
  });
});
