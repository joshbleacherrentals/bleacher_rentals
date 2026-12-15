import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Spec: docs/specs/quote-detail-01-reactive-quote.md §7 (test 4).
//
// The page used to load its quote in an effect, which no test could see (QuoteActionBar.test.tsx
// says so). It now reads `useQuoteDetail`, so what the page draws for each state of that hook can
// be checked. Everything around the page is replaced; the tabs are bare markers.

const mocks = vi.hoisted(() => ({
  state: { quote: null, isLoading: true, error: null } as {
    quote: unknown;
    isLoading: boolean;
    error: Error | null;
  },
  submission: null as unknown,
  can: {} as Record<string, boolean>,
}));

vi.mock("../../hooks/useQuoteDetail", () => ({ useQuoteDetail: () => mocks.state }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/quotes-bookings/ev-1",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/utils/supabase/useClerkSupabaseClient", () => ({ useClerkSupabaseClient: () => ({}) }));
vi.mock("@/components/providers/SystemProvider", async () => {
  const { DummyDriver, Kysely, SqliteAdapter, SqliteIntrospector, SqliteQueryCompiler } =
    await import("kysely");
  return {
    db: new Kysely({
      dialect: {
        createAdapter: () => new SqliteAdapter(),
        createDriver: () => new DummyDriver(),
        createIntrospector: (kysely) => new SqliteIntrospector(kysely),
        createQueryCompiler: () => new SqliteQueryCompiler(),
      },
    }),
  };
});
vi.mock("@/lib/powersync/typedQuery", () => ({
  expect: () => undefined,
  useTypedQuery: () => ({ data: [], isLoading: false, isFetching: false }),
}));
vi.mock("../../hooks/useEventLineItems", () => ({ useEventLineItems: () => ({ lineItems: [] }) }));
vi.mock("../../hooks/useLeadSubmission", () => ({
  useLeadSubmission: () => ({ sections: mocks.submission, isLoading: false }),
}));
vi.mock("../../hooks/useEventCurrency", () => ({ useEventCurrency: () => "USD" }));
vi.mock("../../hooks/useGoBackOrTo", () => ({ useGoBackOrTo: () => vi.fn() }));
vi.mock("../../hooks/useQuotesBookingsCapabilities", () => ({
  useQuotesBookingsCapabilities: () => mocks.can,
}));
vi.mock("@/features/userAccess/state/usePermissionsStore", () => ({
  usePermissionsStore: () => ({ userId: "user-1" }),
}));
vi.mock("@/features/eventConfiguration/state/useCurrentEventStore", () => ({
  useCurrentEventStore: () => undefined,
}));
vi.mock("@/features/eventConfiguration/functions/loadEventForModal", () => ({
  loadEventForModal: vi.fn(),
}));
vi.mock("@/features/userAccess/logic/getAmRoleForZone", () => ({ getAmRoleForZone: vi.fn() }));
vi.mock("../../db/softDeleteEvent", () => ({ softDeleteEvent: vi.fn() }));
vi.mock("../../db/logQuoteSentLocal", () => ({ logQuoteSentLocal: vi.fn() }));
vi.mock("@/components/toasts/SuccessToast", () => ({ createSuccessToast: vi.fn() }));
vi.mock("@/components/toasts/ErrorToast", () => ({ createErrorToast: vi.fn() }));
vi.mock("../sendQuote/SendQuoteDialog", () => ({ SendQuoteDialog: () => null }));
vi.mock("./QuoteActionBar", () => ({ QuoteActionBar: () => null }));
// The booked date button has its own test (BookedAtButton.test.tsx); here only whether the view draws it.
vi.mock("./BookedAtButton", () => ({
  BookedAtButton: ({ eventId, bookedAt }: { eventId: string; bookedAt: string | null }) => (
    <div data-booked-at-button="" data-event={eventId} data-booked-at={bookedAt ?? ""} />
  ),
}));
// The signing likelihood has its own test (SigningLikelihoodButton.test.tsx); here only whether the
// view draws it, and whether it lets the person edit.
vi.mock("./SigningLikelihoodButton", () => ({
  SigningLikelihoodButton: ({
    eventId,
    value,
    canEdit,
  }: {
    eventId: string;
    value: number | null;
    canEdit: boolean;
  }) => (
    <div
      data-signing-likelihood=""
      data-event={eventId}
      data-value={value ?? ""}
      data-can-edit={String(Boolean(canEdit))}
    />
  ),
}));
// Open AR takes its look from the invoice page's header button; that module pulls in the PDF hooks.
vi.mock("@/features/accountantCollections/components/OpenPdfButton", () => ({
  HEADER_BUTTON: "stand-in-header-button",
}));
// The banner has its own test (InvoiceAttentionBanner.test.tsx); here only whether the view draws it.
vi.mock("./invoice/InvoiceAttentionBanner", () => ({
  InvoiceAttentionBanner: ({ eventId }: { eventId: string }) => (
    <div data-banner="invoice-attention" data-event={eventId} />
  ),
}));
vi.mock("./tabs/ContractTab", () => ({ ContractTab: () => <div data-tab="contract" /> }));
vi.mock("./tabs/BillingTab", () => ({ BillingTab: () => <div data-tab="billing" /> }));
vi.mock("./tabs/FilesTab", () => ({ FilesTab: () => <div data-tab="files" /> }));
vi.mock("./tabs/LogTab", () => ({ LogTab: () => <div data-tab="log" /> }));
vi.mock("./tabs/MessagesTab", () => ({ MessagesTab: () => <div data-tab="messages" /> }));

import { QuoteDetailView } from "./QuoteDetailView";

function quote(over: Record<string, unknown> = {}) {
  return {
    id: "ev-1",
    eventName: "Spring Gala",
    deleted: false,
    taxAmountCents: 0,
    createdByUserUuid: "user-1",
    contact: { id: "c1", firstName: "Dana", lastName: "Whitfield", email: null, phone: null },
    financeContact: null,
    ...over,
  };
}

const render = () => renderToStaticMarkup(<QuoteDetailView eventId="ev-1" />);

beforeEach(() => {
  mocks.can = {};
  mocks.submission = null;
  mocks.state = { quote: null, isLoading: true, error: null };
});

describe("QuoteDetailView", () => {
  it("shows the loading message while the quote is loading", () => {
    mocks.state = { quote: null, isLoading: true, error: null };
    expect(render()).toContain("Loading quote...");
  });

  it("says the quote was not found, with a way back, when there is none", () => {
    mocks.state = { quote: null, isLoading: false, error: null };
    const html = render();
    expect(html).toContain("Quote not found");
    expect(html).toContain("Back to Quotes &amp; Bookings");
  });

  it("says not found when a query failed", () => {
    mocks.state = { quote: null, isLoading: false, error: new Error("boom") };
    expect(render()).toContain("Quote not found");
  });

  it("draws the event name and quote number as the heading, and the Contract tab", () => {
    mocks.state = { quote: quote({ invoiceNumber: 1042 }), isLoading: false, error: null };
    const html = render();
    expect(html).toMatch(/<h1[^>]*>Spring Gala \(#000001042\)<\/h1>/);
    expect(html).toContain('data-tab="contract"');
    expect(html).not.toContain("Loading quote...");
  });

  it("has a Submission tab only for a quote made from the website form", () => {
    mocks.state = { quote: quote(), isLoading: false, error: null };
    expect(render()).not.toContain("Submission");

    mocks.submission = [{ title: "Contact", rows: [] }];
    expect(render()).toContain("Submission");
  });

  it("draws the event name alone when the quote has no number yet", () => {
    mocks.state = { quote: quote({ invoiceNumber: null }), isLoading: false, error: null };
    expect(render()).toMatch(/<h1[^>]*>Spring Gala<\/h1>/);
  });

  it("draws whatever title the hook holds: a renamed quote shows its new name", () => {
    mocks.state = { quote: quote({ eventName: "Spring Gala" }), isLoading: false, error: null };
    expect(render()).toContain("Spring Gala");

    mocks.state = { quote: quote({ eventName: "Autumn Gala" }), isLoading: false, error: null };
    const html = render();
    expect(html).toContain("Autumn Gala");
    expect(html).not.toContain("Spring Gala");
  });

  it("shows the deleted banner for a deleted quote", () => {
    mocks.state = { quote: quote({ deleted: true }), isLoading: false, error: null };
    expect(render()).toContain("This quote was deleted");
  });

  // docs/specs/qbo-invoice-09-banner.md §4: the banner is drawn above the tab bar, only when the user
  // may see the invoice alerts and the quote is not deleted.
  describe("the QuickBooks invoice banner", () => {
    const BANNER = 'data-banner="invoice-attention"';

    it("is drawn for a user who may see the invoice alerts, for the quote on the card", () => {
      mocks.can = { seeInvoiceAlerts: true };
      mocks.state = { quote: quote(), isLoading: false, error: null };
      const html = render();

      expect(html).toContain(BANNER);
      expect(html).toContain('data-event="ev-1"');
    });

    it("is drawn above the header and the tab bar", () => {
      mocks.can = { seeInvoiceAlerts: true };
      mocks.state = { quote: quote(), isLoading: false, error: null };
      const html = render();

      expect(html.indexOf(BANNER)).toBeGreaterThanOrEqual(0);
      expect(html.indexOf(BANNER)).toBeLessThan(html.indexOf("<h1"));
      expect(html.indexOf(BANNER)).toBeLessThan(html.indexOf('role="tablist"'));
    });

    it("S5: is not drawn for a user who may not see the invoice alerts (an admin alone)", () => {
      mocks.can = { seeInvoiceAlerts: false, manageQuickBooksInvoice: true };
      mocks.state = { quote: quote(), isLoading: false, error: null };

      expect(render()).not.toContain(BANNER);
    });

    it("is not drawn when the capability is absent", () => {
      mocks.can = {};
      mocks.state = { quote: quote(), isLoading: false, error: null };

      expect(render()).not.toContain(BANNER);
    });

    it("S7: is not drawn on a deleted quote, which keeps its own notice", () => {
      mocks.can = { seeInvoiceAlerts: true };
      mocks.state = { quote: quote({ deleted: true }), isLoading: false, error: null };
      const html = render();

      expect(html).not.toContain(BANNER);
      expect(html).toContain("This quote was deleted");
    });

    it("is not drawn while the quote is loading or when there is none", () => {
      mocks.can = { seeInvoiceAlerts: true };
      mocks.state = { quote: null, isLoading: true, error: null };
      expect(render()).not.toContain(BANNER);

      mocks.state = { quote: null, isLoading: false, error: null };
      expect(render()).not.toContain(BANNER);
    });
  });

  // The Open AR button in the header: a link to the invoice page in a new tab, drawn by the
  // `openAp` capability (admin and accountant) and by nothing else.
  describe("the Open AR button", () => {
    const LINK = 'href="/accountant/invoice?id=ev-1&amp;tab=info"';

    it("is drawn in the header, above the tab bar, for a user who may open the invoice page", () => {
      mocks.can = { openAp: true };
      mocks.state = { quote: quote(), isLoading: false, error: null };
      const html = render();

      expect(html).toContain(LINK);
      expect(html).toContain("Open AR");
      expect(html.indexOf(LINK)).toBeGreaterThan(html.indexOf("<h1"));
      expect(html.indexOf(LINK)).toBeLessThan(html.indexOf('role="tablist"'));
    });

    it("opens in a new tab", () => {
      mocks.can = { openAp: true };
      mocks.state = { quote: quote(), isLoading: false, error: null };

      expect(render()).toMatch(/<a [^>]*target="_blank"[^>]*>/);
    });

    it("is not drawn for a user who may not", () => {
      mocks.can = { openAp: false };
      mocks.state = { quote: quote(), isLoading: false, error: null };
      const html = render();

      expect(html).not.toContain("Open AR");
      expect(html).not.toContain("/accountant/invoice");
    });

    it("is not drawn when the capability is absent", () => {
      mocks.can = {};
      mocks.state = { quote: quote(), isLoading: false, error: null };

      expect(render()).not.toContain("Open AR");
    });

    it("is not drawn while the quote is loading or when there is none", () => {
      mocks.can = { openAp: true };
      mocks.state = { quote: null, isLoading: true, error: null };
      expect(render()).not.toContain("Open AR");

      mocks.state = { quote: null, isLoading: false, error: null };
      expect(render()).not.toContain("Open AR");
    });
  });

  // The signing likelihood (docs/specs/signing-likelihood.md): in the Contract tab's action row, for
  // a quote that is New or Quote Sent; editable by `manageQuote` and not on a deleted quote.
  describe("the signing likelihood", () => {
    const ELEMENT = "data-signing-likelihood";

    it.each(["draft", "quoted"])(
      "is drawn for a %s quote, with its event and value",
      (eventStatus) => {
        mocks.can = { manageQuote: true };
        mocks.state = {
          quote: quote({ eventStatus, signingLikelihood: 40 }),
          isLoading: false,
          error: null,
        };
        const html = render();

        expect(html).toContain(ELEMENT);
        expect(html).toContain('data-event="ev-1"');
        expect(html).toContain('data-value="40"');
      },
    );

    it("is drawn with no value when none is set", () => {
      mocks.can = { manageQuote: true };
      mocks.state = {
        quote: quote({ eventStatus: "quoted", signingLikelihood: null }),
        isLoading: false,
        error: null,
      };

      expect(render()).toContain('data-value=""');
    });

    it("is drawn in the Contract tab's action row, before the contract total", () => {
      mocks.can = { manageQuote: true };
      mocks.state = { quote: quote({ eventStatus: "quoted" }), isLoading: false, error: null };
      const html = render();

      expect(html.indexOf(ELEMENT)).toBeGreaterThan(html.indexOf('role="tablist"'));
      expect(html.indexOf(ELEMENT)).toBeLessThan(html.indexOf("Contract Total"));
    });

    it.each(["booked", "unsigned_changes", "lost", null])(
      "is not drawn for a quote whose status is %s",
      (eventStatus) => {
        mocks.can = { manageQuote: true };
        mocks.state = {
          quote: quote({ eventStatus, signingLikelihood: 40 }),
          isLoading: false,
          error: null,
        };

        expect(render()).not.toContain(ELEMENT);
      },
    );

    it("may be edited by whoever manages the quote", () => {
      mocks.can = { manageQuote: true };
      mocks.state = { quote: quote({ eventStatus: "quoted" }), isLoading: false, error: null };

      expect(render()).toContain('data-can-edit="true"');
    });

    it("is shown but read-only to an accountant, a viewer and an account manager on another's quote", () => {
      // None of them has manageQuote; an accountant's changeStatus does not give the edit.
      const cans: Record<string, boolean>[] = [
        { manageQuote: false, changeStatus: true },
        { manageQuote: false },
        {},
      ];
      for (const can of cans) {
        mocks.can = can;
        mocks.state = { quote: quote({ eventStatus: "quoted" }), isLoading: false, error: null };
        const html = render();

        expect(html).toContain(ELEMENT);
        expect(html).toContain('data-can-edit="false"');
      }
    });

    it("is shown but read-only on a deleted quote", () => {
      mocks.can = { manageQuote: true };
      mocks.state = {
        quote: quote({ eventStatus: "quoted", deleted: true }),
        isLoading: false,
        error: null,
      };
      const html = render();

      expect(html).toContain(ELEMENT);
      expect(html).toContain('data-can-edit="false"');
    });
  });

  // The booked date button, in the Contract tab's action row beside the status button: drawn for a
  // booked quote, by `manageQuote` (Edit and Delete's rule), and not on a deleted quote.
  describe("the booked date button", () => {
    const BUTTON = "data-booked-at-button";

    it("is drawn for a booked quote, for the quote on the card and the date it has", () => {
      mocks.can = { manageQuote: true };
      mocks.state = {
        quote: quote({ eventStatus: "booked", bookedAt: "2026-11-12T17:00:00.000Z" }),
        isLoading: false,
        error: null,
      };
      const html = render();

      expect(html).toContain(BUTTON);
      expect(html).toContain('data-event="ev-1"');
      expect(html).toContain('data-booked-at="2026-11-12T17:00:00.000Z"');
    });

    it("is drawn in the Contract tab's action row: under the tab bar, before the contract total, above the tab's content", () => {
      mocks.can = { manageQuote: true };
      mocks.state = { quote: quote({ eventStatus: "booked" }), isLoading: false, error: null };
      const html = render();

      expect(html.indexOf(BUTTON)).toBeGreaterThan(html.indexOf('role="tablist"'));
      expect(html.indexOf(BUTTON)).toBeLessThan(html.indexOf("Contract Total"));
      expect(html.indexOf(BUTTON)).toBeLessThan(html.indexOf('data-tab="contract"'));
    });

    it("is drawn for a booked quote that has no booked_at, to set one", () => {
      mocks.can = { manageQuote: true };
      mocks.state = {
        quote: quote({ eventStatus: "booked", bookedAt: null }),
        isLoading: false,
        error: null,
      };

      expect(render()).toContain(BUTTON);
    });

    it.each(["draft", "quoted", "unsigned_changes", "lost", null])(
      "is not drawn for a quote whose status is %s",
      (eventStatus) => {
        mocks.can = { manageQuote: true };
        mocks.state = { quote: quote({ eventStatus }), isLoading: false, error: null };

        expect(render()).not.toContain(BUTTON);
      },
    );

    it("is not drawn for a user who may not manage the quote", () => {
      mocks.can = { manageQuote: false };
      mocks.state = { quote: quote({ eventStatus: "booked" }), isLoading: false, error: null };
      expect(render()).not.toContain(BUTTON);

      mocks.can = {};
      expect(render()).not.toContain(BUTTON);
    });

    it("is not drawn on a deleted quote, which has no actions", () => {
      mocks.can = { manageQuote: true };
      mocks.state = {
        quote: quote({ eventStatus: "booked", deleted: true }),
        isLoading: false,
        error: null,
      };

      expect(render()).not.toContain(BUTTON);
    });
  });

  // The status button on the Contract tab: clickable by `changeStatus` — which an accountant has
  // without `manageQuote` — and never on a deleted quote. Without it, only the status badge.
  describe("the status button", () => {
    const CLICKABLE = 'aria-haspopup="menu"';

    it("is clickable for whoever may change the status", () => {
      mocks.can = { changeStatus: true };
      mocks.state = { quote: quote({ eventStatus: "quoted" }), isLoading: false, error: null };
      const html = render();

      expect(html).toContain(CLICKABLE);
      expect(html).toContain("Quote Sent");
    });

    it("is clickable for a user who may change the status but not manage the quote (the accountant)", () => {
      mocks.can = { manageQuote: false, changeStatus: true };
      mocks.state = { quote: quote({ eventStatus: "quoted" }), isLoading: false, error: null };

      expect(render()).toContain(CLICKABLE);
    });

    it("is only a badge for a user who may not change the status, even one who manages the quote", () => {
      mocks.can = { manageQuote: true, changeStatus: false };
      mocks.state = { quote: quote({ eventStatus: "quoted" }), isLoading: false, error: null };
      const html = render();

      expect(html).not.toContain(CLICKABLE);
      expect(html).toContain("Quote Sent");

      mocks.can = {};
      expect(render()).not.toContain(CLICKABLE);
    });

    it("is only a badge on a deleted quote, whatever the capabilities say", () => {
      mocks.can = { manageQuote: true, changeStatus: true };
      mocks.state = {
        quote: quote({ eventStatus: "quoted", deleted: true }),
        isLoading: false,
        error: null,
      };

      expect(render()).not.toContain(CLICKABLE);
    });
  });

  it("does not read the quote once itself: that is the hook's job now", () => {
    // A server render never runs effects, so a render cannot show a one-time read. The source can.
    const source = readFileSync(join(__dirname, "QuoteDetailView.tsx"), "utf8");
    expect(source).not.toMatch(/fetchQuoteDetail/);
    expect(source).toMatch(/useQuoteDetail\(eventId\)/);
  });
});
