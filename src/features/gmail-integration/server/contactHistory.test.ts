import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const pullContactEmails = vi.fn();
vi.mock("./contactEmails", async (actual) => ({
  ...(await actual<typeof import("./contactEmails")>()),
  pullContactEmails: (...args: unknown[]) => pullContactEmails(...args),
}));

import type { ContactEmail } from "./contactEmails";
import {
  mergeContactEmails,
  pullContactHistory,
  searchEveryMailbox,
  type HistoryDeps,
  type HistoryStore,
} from "./contactHistory";

const email = (
  messageId: string,
  copies: { mailbox: string; id: string }[],
  over: Partial<ContactEmail> = {},
): ContactEmail => ({
  id: copies[0].id,
  threadId: `t-${messageId}`,
  messageId: `<${messageId}@x>`,
  inReplyTo: null,
  references: null,
  from: "Pat <pat@customer.com>",
  to: "josh@bleacherrentals.com",
  cc: null,
  subject: "Hello",
  date: "Mon, 1 Dec 2026 10:00:00 +0000",
  snippet: "hi",
  internalDate: 1_000,
  labelIds: [],
  direction: "received",
  copies: copies.map((c) => ({ ...c, threadId: `t-${messageId}` })),
  ...over,
});

function fakeStore(saved: { id: string; mailbox: string; google_id: string }[] = []) {
  const store = {
    findCopies: vi.fn(async (ids: string[]) => saved.filter((c) => ids.includes(c.google_id))),
    findLinkedIds: vi.fn(async () => new Set<string>()),
    insertEmails: vi.fn(async () => {}),
    insertLinks: vi.fn(async () => {}),
    markPulled: vi.fn(async () => {}),
  } satisfies HistoryStore;
  return store;
}

function deps(store: HistoryStore, over: Partial<HistoryDeps> = {}): HistoryDeps {
  let n = 0;
  return {
    store,
    isBlocked: async () => ({ status: "allowed" }),
    search: async () => [],
    now: () => "2026-12-09T12:00:00.000Z",
    newId: () => `new-${++n}`,
    ...over,
  };
}

const contact = { id: "c1", email: " Pat@Customer.com " };

describe("pullContactHistory", () => {
  it("saves every new copy and links the contact once per email, then marks the address done", async () => {
    const store = fakeStore();
    const search = vi.fn(async () => [
      email("a", [
        { mailbox: "josh@bleacherrentals.com", id: "g1" },
        { mailbox: "mike@bleacherrentals.com", id: "g2" },
      ]),
      email("b", [{ mailbox: "josh@bleacherrentals.com", id: "g3" }]),
    ]);

    const result = await pullContactHistory(deps(store, { search }), contact);

    expect(search).toHaveBeenCalledWith("pat@customer.com");
    expect(result).toMatchObject({ status: "pulled", emailsAdded: 3, linksAdded: 2 });
    expect(store.insertEmails.mock.calls.flat(2)).toHaveLength(3);
    expect(store.insertLinks.mock.calls.flat(2)).toHaveLength(2);
    expect(store.markPulled).toHaveBeenCalledWith("c1", "pat@customer.com");
  });

  it("saves nothing twice: a saved copy is reused and only the missing link is added", async () => {
    const store = fakeStore([
      { id: "saved-1", mailbox: "josh@bleacherrentals.com", google_id: "g1" },
    ]);
    const search = async () => [email("a", [{ mailbox: "josh@bleacherrentals.com", id: "g1" }])];

    const result = await pullContactHistory(deps(store, { search }), contact);

    expect(result).toMatchObject({ status: "pulled", emailsAdded: 0, linksAdded: 1 });
    expect(store.insertLinks.mock.calls.flat(2)).toEqual([
      expect.objectContaining({ contact_uuid: "c1", email_message_uuid: "saved-1" }),
    ]);
  });

  it("searches nothing for a blocked or company address, and counts it done", async () => {
    const store = fakeStore();
    const search = vi.fn(async () => []);
    const isBlocked = async () =>
      ({ status: "blocked", reason: "company-domain", domain: "bleacherrentals.com" }) as const;

    const result = await pullContactHistory(deps(store, { search, isBlocked }), contact);

    expect(result).toEqual({ status: "blocked" });
    expect(search).not.toHaveBeenCalled();
    expect(store.markPulled).toHaveBeenCalledWith("c1", "pat@customer.com");
  });

  it("leaves the contact to try again when Blocked Emails cannot be read or Gmail fails", async () => {
    const store = fakeStore();
    const unreadable = await pullContactHistory(
      deps(store, { isBlocked: async () => ({ status: "unreadable", message: "down" }) }),
      contact,
    );
    const broken = await pullContactHistory(
      deps(store, {
        search: async () => {
          throw new Error("Gmail API 500");
        },
      }),
      contact,
    );

    expect(unreadable).toEqual({ status: "failed", error: expect.stringMatching(/down/) });
    expect(broken).toEqual({ status: "failed", error: "Gmail API 500" });
    expect(store.markPulled).not.toHaveBeenCalled();
  });
});

describe("mergeContactEmails", () => {
  it("joins pages of the same email into one, with each copy once, newest first", () => {
    const merged = mergeContactEmails([
      [
        email("a", [{ mailbox: "josh@x.com", id: "g1" }], { internalDate: 1 }),
        email("b", [{ mailbox: "josh@x.com", id: "g2" }], { internalDate: 5 }),
      ],
      [
        email("a", [{ mailbox: "mike@x.com", id: "g9" }], { direction: "sent", internalDate: 1 }),
        email("a", [{ mailbox: "josh@x.com", id: "g1" }], { internalDate: 1 }),
      ],
    ]);

    expect(merged.map((m) => m.messageId)).toEqual(["<b@x>", "<a@x>"]);
    expect(merged[1].copies.map((c) => c.id)).toEqual(["g1", "g9"]);
    expect(merged[1].direction).toBe("sent");
  });
});

describe("searchEveryMailbox", () => {
  const ok = (mailbox: string, extra = {}) => ({
    mailbox,
    fetched: 1,
    hasMore: false,
    nextBefore: null,
    ...extra,
  });

  it("pages back in the mailboxes that have more, and merges what it finds", async () => {
    pullContactEmails
      .mockResolvedValueOnce({
        mailboxes: [ok("josh@x.com", { hasMore: true, nextBefore: 99 }), ok("mike@x.com")],
        messages: [email("a", [{ mailbox: "josh@x.com", id: "g1" }])],
      })
      .mockResolvedValueOnce({
        mailboxes: [ok("josh@x.com")],
        messages: [email("b", [{ mailbox: "josh@x.com", id: "g2" }])],
      });

    const found = await searchEveryMailbox(["josh@x.com", "mike@x.com"])("pat@customer.com");

    expect(pullContactEmails).toHaveBeenLastCalledWith(
      expect.objectContaining({ mailboxes: ["josh@x.com"], before: "99" }),
    );
    expect(found).toHaveLength(2);
  });

  it("fails when a mailbox could not be searched, so the contact is not marked done", async () => {
    pullContactEmails.mockResolvedValueOnce({
      mailboxes: [ok("josh@x.com"), ok("mike@x.com", { fetched: 0, error: "Gmail API 429" })],
      messages: [],
    });

    await expect(
      searchEveryMailbox(["josh@x.com", "mike@x.com"])("pat@customer.com"),
    ).rejects.toThrow(/mike@x.com \(Gmail API 429\)/);
  });
});
