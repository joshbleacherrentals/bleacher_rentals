import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * The handlers behind Save, Preview PDF, Send Quote and the unsaved-changes dialog must refuse
 * while the tax is unknown, whatever the buttons look like: a button can be disabled and a handler
 * can still be reached (a stale closure, a dialog, a future caller). So the handlers are called
 * directly, as the form hands them to its children.
 *
 * There is no client renderer in this repo, so the form is rendered once to static markup, with
 * every child stubbed. The two children that receive handlers record their props.
 */

const m = vi.hoisted(() => ({
  actionProps: null as null | {
    taxBlock: string | null;
    onSave: () => Promise<void>;
    onPreviewPdf: () => Promise<void>;
    onSendQuote: () => Promise<void>;
  },
  guardProps: null as null | { onSave: () => Promise<void> },
  autoTax: { qboError: false, countryMismatch: null as string | null, retry: () => {} },
  createQuoteEvent: vi.fn(),
  updateQuoteEvent: vi.fn(),
  fetchLineItemsForEvent: vi.fn(),
  errorToastNoThrow: vi.fn(),
  errorToast: vi.fn(),
  push: vi.fn(),
  guardConfirm: vi.fn(),
  guardCancel: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: m.push }) }));
vi.mock("@/utils/supabase/useClerkSupabaseClient", () => ({ useClerkSupabaseClient: () => ({}) }));
vi.mock("@/components/toasts/SuccessToast", () => ({ createSuccessToast: vi.fn() }));
vi.mock("@/components/toasts/ErrorToast", () => ({
  createErrorToast: m.errorToast,
  createErrorToastNoThrow: m.errorToastNoThrow,
}));
vi.mock("@/features/alerts/triage", () => ({ triage: vi.fn() }));
vi.mock("@/features/userAccess/state/usePermissionsStore", () => ({
  usePermissionsStore: () => ({ isAdmin: true, isAccountManager: true, userId: "user-1" }),
}));
vi.mock("../../hooks/useQuotesBookingsCapabilities", () => ({
  useQuotesBookingsCapabilities: () => ({ editPaymentSchedule: false }),
}));
vi.mock("../../hooks/useCurrentUserUuid", () => ({ useCurrentUserUuid: () => "user-1" }));
vi.mock("../../hooks/useNavigationGuard", () => ({
  useNavigationGuard: () => ({
    isBlocking: false,
    confirm: m.guardConfirm,
    cancel: m.guardCancel,
  }),
}));
vi.mock("../../hooks/useAutoTax", () => ({ useAutoTax: () => m.autoTax }));
vi.mock("../../db/createQuoteEvent", () => ({ createQuoteEvent: m.createQuoteEvent }));
vi.mock("../../db/updateQuoteEvent", () => ({ updateQuoteEvent: m.updateQuoteEvent }));
vi.mock("../../db/fetchLineItems", () => ({ fetchLineItemsForEvent: m.fetchLineItemsForEvent }));
vi.mock("../../db/logQuoteSentLocal", () => ({ logQuoteSentLocal: vi.fn() }));

vi.mock("./QuoteActionButtons", () => ({
  QuoteActionButtons: (props: NonNullable<typeof m.actionProps>) => {
    m.actionProps = props;
    return null;
  },
}));
vi.mock("./modals/UnsavedChangesDialog", () => ({
  UnsavedChangesDialog: (props: NonNullable<typeof m.guardProps>) => {
    m.guardProps = props;
    return null;
  },
}));
// Zustand answers a server render with the store's initial state, so a state set by the test would
// never be seen. This reads the current state instead and keeps the rest of the store as it is.
vi.mock("../../state/useCreateQuoteStore", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../state/useCreateQuoteStore")>();
  const store = real.useCreateQuoteStore;
  const useCurrentState = Object.assign(
    <T,>(select: (state: ReturnType<typeof store.getState>) => T) => select(store.getState()),
    store,
  );
  return { ...real, useCreateQuoteStore: useCurrentState };
});

// Everything else on the page is not what is under test.
vi.mock("./sections/QuoteDetailsSection", () => ({ QuoteDetailsSection: () => null }));
vi.mock("./sections/ClientInfoSection", () => ({ ClientInfoSection: () => null }));
vi.mock("./sections/EventDetailsSection", () => ({ EventDetailsSection: () => null }));
vi.mock("./sections/LineItemsSection", () => ({ LineItemsSection: () => null }));
vi.mock("./sections/TotalsDisplay", () => ({ TotalsDisplay: () => null }));
vi.mock("./sections/NotesSection", () => ({ NotesSection: () => null }));
vi.mock("./sections/PaymentScheduleSection", () => ({ PaymentScheduleSection: () => null }));
vi.mock("./sections/TermsSection", () => ({ TermsSection: () => null }));
vi.mock("./modals/AddLineItemModal", () => ({ AddLineItemModal: () => null }));
vi.mock("./modals/EditPaymentScheduleModal", () => ({ EditPaymentScheduleModal: () => null }));
vi.mock("./modals/PriceChangeDialog", () => ({ PriceChangeDialog: () => null }));
vi.mock("../sendQuote/SendQuoteDialog", () => ({ SendQuoteDialog: () => null }));

import { useCreateQuoteStore } from "../../state/useCreateQuoteStore";
import { CreateQuoteForm } from "./CreateQuoteForm";

/** Renders the form once and returns the handlers it handed to its children. */
function renderForm() {
  renderToStaticMarkup(<CreateQuoteForm />);
  return {
    save: () => m.actionProps!.onSave(),
    preview: () => m.actionProps!.onPreviewPdf(),
    send: () => m.actionProps!.onSendQuote(),
    guardSave: () => m.guardProps!.onSave(),
    taxBlock: m.actionProps!.taxBlock,
  };
}

const writes = () => m.createQuoteEvent.mock.calls.length + m.updateQuoteEvent.mock.calls.length;

describe("CreateQuoteForm: no save while the tax is unknown", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.actionProps = null;
    m.guardProps = null;
    m.autoTax = { qboError: false, countryMismatch: null, retry: () => {} };
    m.createQuoteEvent.mockResolvedValue("event-1");
    m.updateQuoteEvent.mockResolvedValue(undefined);
    m.fetchLineItemsForEvent.mockResolvedValue([]);
    useCreateQuoteStore.getState().resetForm();
  });

  const unknownTax: [string, () => void, string][] = [
    [
      "the rate is loading",
      () => useCreateQuoteStore.setState({ taxLoading: true }),
      "Loading tax…",
    ],
    [
      "the QuickBooks request failed",
      () => {
        m.autoTax = { ...m.autoTax, qboError: true };
      },
      "The tax could not be loaded from QuickBooks. Retry, or type the tax by hand.",
    ],
    [
      "the office and the address are in different countries",
      () => {
        m.autoTax = { ...m.autoTax, countryMismatch: "cad-office-us-address" };
      },
      "The tax cannot be calculated for this office and address. Type the tax by hand, or pick an office in the same country.",
    ],
  ];

  describe.each(unknownTax)("when %s", (_name, arrange, message) => {
    beforeEach(arrange);

    it("passes the block to the buttons", () => {
      expect(renderForm().taxBlock).not.toBeNull();
    });

    it.each([
      ["Save", "save"],
      ["Preview PDF", "preview"],
      ["Send Quote", "send"],
      ["Save in the unsaved-changes dialog", "guardSave"],
    ] as const)("%s writes nothing and says why", async (_label, handler) => {
      const form = renderForm();

      await form[handler]();

      expect(writes()).toBe(0);
      // The tax message, not a later validation: the handler stopped at the tax.
      expect(m.errorToastNoThrow).toHaveBeenCalledWith([message]);
      expect(m.errorToast).not.toHaveBeenCalled();
      expect(m.push).not.toHaveBeenCalled();
    });

    it("writes nothing when an existing quote is being edited either", async () => {
      useCreateQuoteStore.setState({ editingEventId: "event-9" });
      const form = renderForm();

      await form.save();
      await form.preview();
      await form.send();

      expect(writes()).toBe(0);
    });

    it("keeps the unsaved-changes dialog open instead of leaving the page", async () => {
      await renderForm().guardSave();

      expect(m.guardCancel).toHaveBeenCalledTimes(1);
      expect(m.guardConfirm).not.toHaveBeenCalled();
    });
  });

  describe("a tax typed by hand is the way out", () => {
    it.each([
      ["while the rate is loading", () => useCreateQuoteStore.setState({ taxLoading: true })],
      [
        "after a failed request",
        () => {
          m.autoTax = { ...m.autoTax, qboError: true };
        },
      ],
      [
        "with the countries in conflict",
        () => {
          m.autoTax = { ...m.autoTax, countryMismatch: "usd-office-ca-address" };
        },
      ],
    ])("Save goes ahead %s", async (_name, arrange) => {
      arrange();
      useCreateQuoteStore.setState({ taxOverrideCents: 4_250 });
      const form = renderForm();

      expect(form.taxBlock).toBeNull();
      await form.save();

      expect(m.createQuoteEvent).toHaveBeenCalledTimes(1);
      expect(m.createQuoteEvent.mock.calls[0][0].taxOverrideCents).toBe(4_250);
      expect(m.push).toHaveBeenCalledWith("/quotes-bookings/event-1");
    });

    it("a typed 0 is an override too", async () => {
      m.autoTax = { ...m.autoTax, qboError: true };
      useCreateQuoteStore.setState({ taxOverrideCents: 0 });

      await renderForm().save();

      expect(m.createQuoteEvent).toHaveBeenCalledTimes(1);
    });
  });

  describe("a known tax does not block", () => {
    it("Save writes a new quote when the rate has loaded", async () => {
      useCreateQuoteStore.setState({ taxPercent: 6.5, taxLoading: false });
      const form = renderForm();

      expect(form.taxBlock).toBeNull();
      await form.save();

      expect(m.createQuoteEvent).toHaveBeenCalledTimes(1);
      expect(m.errorToastNoThrow).not.toHaveBeenCalled();
    });

    it("Save writes when the rate is 0%", async () => {
      useCreateQuoteStore.setState({ taxPercent: 0, taxLoading: false });

      await renderForm().save();

      expect(m.createQuoteEvent).toHaveBeenCalledTimes(1);
    });

    it("Save writes when no rate is asked for at all (no office, no address)", async () => {
      useCreateQuoteStore.setState({ taxPercent: null, taxLoading: false });

      await renderForm().save();

      expect(m.createQuoteEvent).toHaveBeenCalledTimes(1);
    });

    it("Save updates an existing quote", async () => {
      useCreateQuoteStore.setState({ editingEventId: "event-9", taxPercent: 6.5 });

      await renderForm().save();

      expect(m.updateQuoteEvent).toHaveBeenCalledTimes(1);
      expect(m.updateQuoteEvent.mock.calls[0][0]).toBe("event-9");
    });
  });
});
