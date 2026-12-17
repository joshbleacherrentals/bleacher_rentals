import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// Each source's view (PowerSync, Allô, the chat) is stubbed to a marker; the filter comes from the
// URL, set per test.
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/quotes-bookings/evt-1",
  useSearchParams: () => new URLSearchParams(search),
}));
vi.mock("@/features/companiesContacts/hooks/useContactsAll", () => ({
  useContactsAll: () => ({
    contacts: [{ id: "c1", email: "jane@example.com", phone: "905-555-0100" }],
  }),
}));
vi.mock("./AllActivityFeed", () => ({
  AllActivityFeed: (p: { internalEventUuid: string | null; phoneE164: string | null }) => (
    <div
      data-testid="all"
      data-chat={String(p.internalEventUuid)}
      data-phone={String(p.phoneE164)}
    />
  ),
}));
vi.mock("@/features/companiesContacts/components/ContactEmailsTab", () => ({
  ContactEmailsTab: () => <div data-testid="emails" />,
}));
vi.mock("@/features/allo/components/CallsList", () => ({
  CallsList: () => <div data-testid="calls" />,
}));
vi.mock("@/features/allo/components/TextsThread", () => ({
  TextsThread: () => <div data-testid="texts" />,
}));
vi.mock("@/features/conversations/components/ConversationChat", () => ({
  ConversationChat: () => <div data-testid="chat" />,
}));

import { ActivityTimeline } from "./ActivityTimeline";

const CHAT_ONLY = "Internal chat is available to admins, account managers and accountants only.";

beforeEach(() => {
  search = "";
});

describe("ActivityTimeline", () => {
  it("opens on All, with the contact's number, and no Internal filter on a contact's page", () => {
    const html = renderToStaticMarkup(<ActivityTimeline contactUuid="c1" />);
    expect(html).toContain('data-testid="all"');
    expect(html).toContain('data-phone="+19055550100"');
    expect(html).not.toContain(">Internal<");
    expect(html).toContain('aria-selected="true"');
  });

  it("adds the quote's chat to All and offers Internal on a quote", () => {
    const html = renderToStaticMarkup(
      <ActivityTimeline
        contactUuid="c1"
        internal={{ eventUuid: "evt-1", canUse: true }}
        filterParam="activity"
      />,
    );
    expect(html).toContain('data-chat="evt-1"');
    expect(html).toContain(">Internal<");
  });

  it("leaves the chat out of All for someone who cannot use it, and says so under Internal", () => {
    const all = renderToStaticMarkup(
      <ActivityTimeline
        contactUuid="c1"
        internal={{ eventUuid: "evt-1", canUse: false }}
        filterParam="activity"
      />,
    );
    expect(all).toContain('data-chat="null"');

    search = "activity=internal";
    const internal = renderToStaticMarkup(
      <ActivityTimeline
        contactUuid="c1"
        internal={{ eventUuid: "evt-1", canUse: false }}
        filterParam="activity"
      />,
    );
    expect(internal).toContain(CHAT_ONLY);
    expect(internal).not.toContain('data-testid="chat"');
  });

  it("opens the full chat under Internal for someone who can use it", () => {
    search = "activity=internal";
    const html = renderToStaticMarkup(
      <ActivityTimeline
        contactUuid="c1"
        internal={{ eventUuid: "evt-1", canUse: true }}
        filterParam="activity"
      />,
    );
    expect(html).toContain('data-testid="chat"');
  });

  it("asks for a contact when the quote has none", () => {
    search = "activity=calls";
    const html = renderToStaticMarkup(
      <ActivityTimeline
        contactUuid={null}
        internal={{ eventUuid: "evt-1", canUse: true }}
        filterParam="activity"
      />,
    );
    expect(html).toContain("Add a contact to see emails, calls and texts with them.");
  });
});
