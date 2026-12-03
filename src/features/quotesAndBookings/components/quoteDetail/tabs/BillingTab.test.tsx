import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// The tab is a client component wired to PowerSync, Clerk permissions and
// toasts. Everything except the money logic is stubbed — what is under test is
// what the numbers say.
const { mockInstallments, mockPayments, mockPerms, mockCurrencyResolved } = vi.hoisted(() => ({
  mockInstallments: vi.fn(),
  mockPayments: vi.fn(),
  mockPerms: vi.fn(),
  mockCurrencyResolved: vi.fn(),
}));

vi.mock("../../../hooks/usePaymentInstallments", () => ({
  usePaymentInstallments: () => ({ installments: mockInstallments(), isLoading: false }),
}));
vi.mock("../../../hooks/usePaymentHistory", () => ({
  usePaymentHistory: () => ({ payments: mockPayments(), isLoading: false }),
}));
vi.mock("../../../hooks/useEventCurrency", () => ({
  useEventCurrency: () => "USD",
  useEventCurrencyState: () => ({ currency: "USD", isResolved: mockCurrencyResolved() }),
}));
vi.mock("../../../hooks/useEventIsQbo", () => ({ useEventIsQbo: () => false }));
vi.mock("../../../db/setEventIsQbo", () => ({ setEventIsQbo: vi.fn() }));
vi.mock("@/components/toasts/ErrorToast", () => ({ createErrorToast: vi.fn() }));
// The buttons are their own component with their own tests; here only whether the tab draws them.
vi.mock("../invoice/InvoiceButtons", () => ({
  InvoiceButtons: ({ eventId }: { eventId: string }) => (
    <div data-testid="invoice-buttons" data-event-id={eventId} />
  ),
}));
vi.mock("@/features/userAccess/state/usePermissionsStore", () => ({
  usePermissionsStore: () => mockPerms(),
}));
vi.mock("../../../hooks/useUserNames", () => ({
  useUserNames: () => new Map([["user-7", "Dana Whitfield"]]),
}));
// A bare input that keeps the one thing the tab decides: whether it is disabled.
vi.mock("@/components/ui/checkbox", () => ({
  Checkbox: ({ disabled }: { disabled?: boolean }) => (
    <input type="checkbox" data-testid="qbo-flag" disabled={disabled} />
  ),
}));

import { BillingTab } from "./BillingTab";
import type { QuoteDetail } from "../../../db/fetchQuoteDetail";

const quote = { id: "evt-1", eventStatus: "booked" } as QuoteDetail;

function installment(over: object = {}) {
  return {
    id: "i1",
    dueDate: "2026-08-31",
    percentageBps: 10000,
    currency: "USD",
    ...over,
  };
}

function payment(over: object = {}) {
  return {
    id: "p1",
    installmentId: null,
    amountCents: 200,
    currency: "USD",
    status: "succeeded",
    paymentMethodType: "card",
    payerName: "Krista Timmermans",
    payerEmail: "krista@bleacherrentals.com",
    receiptUrl: "https://pay.stripe.com/receipts/r1",
    paidAt: "2026-08-13T19:00:40.247+00:00",
    createdAt: "2026-08-13T19:00:40.337+00:00",
    intendedInstallmentId: null,
    entrySource: "stripe",
    recordedByUserUuid: null,
    reference: null,
    notes: null,
    // Soft delete (docs/specs/accountant-quotes-08-payments-readers-skip-deleted.md).
    deletedAt: null,
    deletedByUserUuid: null,
    deleteReason: null,
    ...over,
  };
}

const DELETED = {
  deletedAt: "2026-08-20T09:00:00.000+00:00",
  deletedByUserUuid: "admin-1",
  deleteReason: "entered twice",
};

function render(contractTotalCents = 500000, can: Can = ADMIN, initiallyShowDeleted = false) {
  return renderToStaticMarkup(
    <BillingTab
      quote={quote}
      contractTotalCents={contractTotalCents}
      can={can}
      initiallyShowDeleted={initiallyShowDeleted}
    />,
  );
}

/**
 * Just the "Payments Received" line of the summary.
 *
 * The page is full of deliberate green and red — Balance Due is always red, a
 * history row is coloured by its own sign — so asserting a colour against the
 * whole document proves nothing about this figure.
 */
function paymentsReceivedRow(html: string): string {
  const start = html.lastIndexOf("<div", html.indexOf("Payments Received"));
  return html.slice(start, html.indexOf("</div>", html.indexOf("Payments Received")));
}

/**
 * What the page works out and hands down (docs/specs/accountant-quotes-03-capabilities.md): the
 * tab reads these two answers and never asks who the user is. The store only supplies the user's
 * own id, which the tab stamps on a payment it records.
 */
type Can = Parameters<typeof BillingTab>[0]["can"];

/** An admin: Record Payment drawn, the QuickBooks flag settable, the invoice buttons drawn. */
const ADMIN: Can = {
  recordPayment: true,
  editPaymentSchedule: true,
  setQuickBooksFlag: true,
  manageQuickBooksInvoice: true,
};
/**
 * An account manager, lead or junior (docs/specs/accountant-quotes-06-am-read-only-payments.md):
 * no Record Payment, whatever the quote; the QuickBooks flag is theirs.
 */
const ACCOUNT_MANAGER: Can = {
  recordPayment: false,
  editPaymentSchedule: false,
  setQuickBooksFlag: true,
  manageQuickBooksInvoice: false,
};
/** A viewer: no button, and the flag is read-only. */
const VIEWER: Can = {
  recordPayment: false,
  editPaymentSchedule: false,
  setQuickBooksFlag: false,
  manageQuickBooksInvoice: false,
};

const USER = { userId: "user-7" };

/** The QuickBooks checkbox the tab drew, and the label next to it. */
const qboCheckbox = (html: string) =>
  html.match(/<input[^>]*data-testid="qbo-flag"[^>]*>/)?.[0] ?? "";
const qboLabel = (html: string) => html.match(/<span[^>]*>QuickBooks Invoice<\/span>/)?.[0] ?? "";

describe("BillingTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockInstallments.mockReturnValue([]);
    mockPayments.mockReturnValue([]);
    mockPerms.mockReturnValue(USER);
    mockCurrencyResolved.mockReturnValue(true);
  });

  it("counts a payment made against a quote with no schedule (Bug 2)", () => {
    mockPayments.mockReturnValue([payment({ amountCents: 200 })]);

    const html = render(500000);

    expect(html).toContain("$2.00"); // received
    expect(html).toContain("$4,998.00"); // balance due
    expect(html).not.toContain("No payments recorded yet");
    expect(html).toContain("Krista Timmermans");
  });

  it("shows an installment nobody has paid as unpaid", () => {
    // The schedule row carries no payment state of its own any more — only the
    // term. "Unpaid" here is derived from PaymentHistory having nothing in it.
    // See docs/specs/payment-does-not-invalidate-signature.md §6.
    mockInstallments.mockReturnValue([installment()]);
    mockPayments.mockReturnValue([]);

    const html = render(270000);

    expect(html).toContain("Unpaid");
    expect(html).not.toContain("Partial");
    expect(html).toContain("$2,700.00"); // the whole balance is still owed
  });

  it("shows a partial payment as partial, not paid (Bug 1)", () => {
    mockInstallments.mockReturnValue([installment()]);
    mockPayments.mockReturnValue([payment({ amountCents: 100, installmentId: "i1" })]);

    const html = render(270000);

    expect(html).toContain("Partial");
    expect(html).not.toContain("Paid</span>");
    expect(html).toContain("$1.00"); // what actually arrived
    expect(html).toContain("$2,699.00"); // balance still owed
  });

  it("shows a fully covered installment as paid", () => {
    mockInstallments.mockReturnValue([installment()]);
    mockPayments.mockReturnValue([payment({ amountCents: 270000, installmentId: "i1" })]);

    const html = render(270000);

    expect(html).toContain("Paid");
    expect(html).not.toContain("Partial");
    expect(html).toContain("$0.00"); // balance cleared
  });

  it("reports an overpayment instead of a negative balance", () => {
    mockPayments.mockReturnValue([payment({ amountCents: 600000 })]);

    const html = render(500000);

    expect(html).toContain("Overpaid by");
    expect(html).toContain("$1,000.00");
    expect(html).not.toContain("-$");
  });

  // §6.5: the received total is never clamped, so it has to be readable when it
  // goes the other way. Green money that starts with a minus sign is the one
  // reading of this figure nobody should have to do twice.
  describe("a received total that has gone negative (E1)", () => {
    const refunded = () =>
      mockPayments.mockReturnValue([
        payment({ id: "a", amountCents: 100000 }),
        payment({ id: "b", amountCents: -250000 }),
      ]);

    it("is shown in red rather than green", () => {
      refunded();

      const summary = paymentsReceivedRow(render(500000));

      expect(summary).toContain("text-red-600");
      expect(summary).not.toContain("text-green-600");
    });

    it("still shows the real figure, unclamped", () => {
      refunded();

      expect(paymentsReceivedRow(render(500000))).toContain("-$1,500.00");
    });

    it("leaves the ordinary case green", () => {
      mockPayments.mockReturnValue([payment({ amountCents: 100000 })]);

      const summary = paymentsReceivedRow(render(500000));

      expect(summary).toContain("text-green-600");
      expect(summary).not.toContain("text-red-600");
    });
  });

  it("names every installment a split payment landed on", () => {
    mockInstallments.mockReturnValue([
      installment({ id: "i1", dueDate: "2026-08-31", percentageBps: 5000 }),
      installment({ id: "i2", dueDate: "2026-09-16", percentageBps: 5000 }),
    ]);
    mockPayments.mockReturnValue([payment({ amountCents: 150000, installmentId: "i1" })]);

    const html = render(200000);

    expect(html).toContain("Aug 31, 2026");
    expect(html).toContain("Sep 16, 2026");
    expect(html).toContain("$1,000.00");
    expect(html).toContain("$500.00");
  });

  it("marks money that no installment can absorb as unapplied", () => {
    mockInstallments.mockReturnValue([installment()]);
    mockPayments.mockReturnValue([payment({ amountCents: 150000 })]);

    const html = render(100000);

    expect(html).toContain("Unapplied");
  });

  it("excludes a foreign-currency payment from the balance and says so", () => {
    mockInstallments.mockReturnValue([installment()]);
    mockPayments.mockReturnValue([payment({ amountCents: 100000, currency: "CAD" })]);

    const html = render(100000);

    expect(html).toContain("not included in this balance");
    expect(html).toContain("CAD");
    expect(html).toContain("$1,000.00"); // full balance still due
  });

  // ── Deleted payments (docs/specs/accountant-quotes-08-payments-readers-skip-deleted.md) ──
  // The hook returns every row; the list hides the deleted ones, and the allocation — which still
  // receives them — leaves them out of every figure.

  describe("a deleted payment", () => {
    it("is not listed", () => {
      mockPayments.mockReturnValue([
        payment({ id: "live", payerName: "Live Payer", amountCents: 1000 }),
        payment({ id: "gone", payerName: "Deleted Payer", amountCents: 5000, ...DELETED }),
      ]);

      const html = render(500000);

      expect(html).toContain("Live Payer");
      expect(html).not.toContain("Deleted Payer");
    });

    it("is not in the received total or the balance", () => {
      mockPayments.mockReturnValue([payment({ id: "gone", amountCents: 120000, ...DELETED })]);

      const html = render(500000);

      expect(paymentsReceivedRow(html)).toContain("$0.00");
      expect(html).toContain("$5,000.00"); // the whole contract is still owed
      expect(html).not.toContain("$1,200.00");
    });

    it("does not fill an installment it was applied to", () => {
      mockInstallments.mockReturnValue([installment()]);
      mockPayments.mockReturnValue([
        payment({ id: "gone", amountCents: 270000, installmentId: "i1", ...DELETED }),
      ]);

      const html = render(270000);

      expect(html).toContain("Unpaid");
      expect(html).not.toContain("Paid</span>");
      expect(html).not.toContain("Partial");
      expect(html).toContain("$2,700.00"); // still owed in full
    });

    it("does not reopen an installment when it was a refund", () => {
      mockInstallments.mockReturnValue([installment()]);
      mockPayments.mockReturnValue([
        payment({ id: "paid", amountCents: 270000, installmentId: "i1" }),
        payment({ id: "refund", amountCents: -270000, installmentId: "i1", ...DELETED }),
      ]);

      const html = render(270000);

      expect(html).toContain("Paid");
      expect(html).toContain("$0.00"); // balance cleared
      expect(html).not.toContain("-$2,700.00");
    });

    it("leaves 'No payments recorded yet' when every payment is deleted", () => {
      mockPayments.mockReturnValue([payment({ id: "gone", ...DELETED })]);

      const html = render(500000);

      expect(html).toContain("No payments recorded yet");
    });
  });

  // ── Show deleted (docs/specs/accountant-quotes-09-payments-edit-delete-ui.md §3, §6.3) ──

  describe("the Show deleted switch", () => {
    const DELETED_ROW = { id: "gone", payerName: "Deleted Payer", amountCents: 5000, ...DELETED };
    const switchOf = (html: string) => /<button[^>]*role="switch"[^>]*>/.exec(html)?.[0] ?? "";

    it("S6: is there for every role that reads payments — admin, account manager and viewer alike", () => {
      for (const can of [ADMIN, ACCOUNT_MANAGER, VIEWER]) {
        const html = render(500000, can);
        expect(switchOf(html)).not.toBe("");
        expect(html).toContain("Show deleted");
      }
    });

    it("is off to begin with, and says so to assistive technology", () => {
      expect(switchOf(render())).toContain('aria-checked="false"');
    });

    it("S5: off, a deleted payment is not listed", () => {
      mockPayments.mockReturnValue([
        payment({ id: "live", payerName: "Live Payer", amountCents: 1000 }),
        payment(DELETED_ROW),
      ]);
      const html = render();
      expect(html).toContain("Live Payer");
      expect(html).not.toContain("Deleted Payer");
    });

    it("S5: on, it is listed in the same table, in place", () => {
      mockPayments.mockReturnValue([
        payment({ id: "live", payerName: "Live Payer", amountCents: 1000 }),
        payment(DELETED_ROW),
      ]);
      const html = render(500000, ADMIN, true);
      expect(switchOf(html)).toContain('aria-checked="true"');
      expect(html.indexOf("Live Payer")).toBeGreaterThan(-1);
      expect(html.indexOf("Deleted Payer")).toBeGreaterThan(-1);
      // One table, not a second one below the ledger (D5 A).
      expect(html.match(/<table/g)?.length).toBe(1);
    });

    it("S5: on, a deleted payment is greyed, its amount struck through, with a Deleted badge", () => {
      mockPayments.mockReturnValue([payment(DELETED_ROW)]);
      const row = render(500000, ADMIN, true);
      const tr =
        /<tr[^>]*aria-label="Payment details for[^"]*"[^>]*>[\s\S]*?<\/tr>/.exec(row)?.[0] ?? "";
      expect(tr).toContain("opacity-60");
      expect(tr).toContain("line-through");
      expect(tr).toContain(">Deleted</span>");
    });

    it("on, a payment that is not deleted is neither greyed nor struck through nor badged", () => {
      mockPayments.mockReturnValue([payment({ id: "live", amountCents: 1000 })]);
      const html = render(500000, ADMIN, true);
      expect(html).not.toContain("line-through");
      expect(html).not.toContain(">Deleted</span>");
      expect(html).not.toContain("opacity-60");
    });

    it("on, a deleted payment's 'Applied To' says it was not counted because it was deleted", () => {
      mockPayments.mockReturnValue([payment(DELETED_ROW)]);
      expect(render(500000, ADMIN, true)).toContain("Not counted (deleted)");
    });

    it("S5: the totals are identical on or off", () => {
      mockInstallments.mockReturnValue([installment()]);
      mockPayments.mockReturnValue([
        payment({ id: "live", amountCents: 100000, installmentId: "i1" }),
        payment({ ...DELETED_ROW, amountCents: 170000, installmentId: null }),
      ]);
      const off = render(270000);
      const on = render(270000, ADMIN, true);

      expect(paymentsReceivedRow(on)).toBe(paymentsReceivedRow(off));
      for (const figure of ["$1,000.00", "$1,700.00", "Partial"]) {
        expect(on.includes(figure)).toBe(off.includes(figure));
      }
      // The deleted $1,700.00 is listed when on, and counted in no figure either way.
      expect(on).toContain("Deleted Payer");
      expect(paymentsReceivedRow(on)).toContain("$1,000.00");
      expect(paymentsReceivedRow(on)).not.toContain("$2,700.00");
    });

    it("on, with only deleted payments, the list is shown and 'No payments' is not", () => {
      mockPayments.mockReturnValue([payment(DELETED_ROW)]);
      expect(render(500000, ADMIN, true)).not.toContain("No payments recorded yet");
      expect(render(500000, ADMIN, false)).toContain("No payments recorded yet");
    });
  });

  // ── Manual payment entry (docs/specs/manual-payment-entry.md §6.1, §6.4) ──

  // docs/specs/accountant-quotes-06-am-read-only-payments.md: one answer, `can.recordPayment`. The
  // button is drawn when it is true and not drawn when it is false — there is no disabled state.
  describe("the + Record Payment button", () => {
    it("is offered to an admin, enabled", () => {
      const html = render(500000, ADMIN);
      expect(html).toContain("+ Record Payment");
      expect(html).toContain("Record a check, ACH or manual card payment");
      expect(html).not.toContain("disabled");
    });

    it("S1: an account manager is not shown it — lead and junior get the same answer", () => {
      const html = render(500000, ACCOUNT_MANAGER);
      expect(html).not.toContain("+ Record Payment");
    });

    it("S1: …but still reads the payment history in full", () => {
      mockPayments.mockReturnValue([payment({ amountCents: 200 })]);

      const html = render(500000, ACCOUNT_MANAGER);

      expect(html).toContain("Payment History");
      expect(html).toContain("Krista Timmermans");
      expect(html).toContain("$2.00");
      expect(html).toContain("Balance Due");
    });

    it("S3: a viewer is not shown it at all", () => {
      const html = render(500000, VIEWER);
      expect(html).not.toContain("+ Record Payment");
      // …but the history is still fully readable.
      expect(html).toContain("Payment History");
    });

    it("is drawn by recordPayment alone", () => {
      expect(render(500000, { ...ADMIN, recordPayment: false })).not.toContain("+ Record Payment");
      expect(render(500000, { ...VIEWER, recordPayment: true })).toContain("+ Record Payment");
    });

    it("has no disabled state and no hint, whatever the answers", () => {
      for (const can of [ADMIN, ACCOUNT_MANAGER, VIEWER]) {
        const html = render(500000, can);
        expect(html).not.toContain("only record a payment on quotes you created");
        expect(html).not.toContain("cursor-not-allowed");
      }
    });
  });

  describe("the QuickBooks Invoice checkbox", () => {
    it("S1: is enabled for an admin", () => {
      const html = render(500000, ADMIN);
      expect(qboCheckbox(html)).not.toBe("");
      expect(qboCheckbox(html)).not.toContain("disabled");
      expect(qboLabel(html)).not.toContain("text-gray-400");
    });

    it("S3: is enabled for an account manager, who cannot record a payment — bookkeeping is not the owner's job", () => {
      const html = render(500000, ACCOUNT_MANAGER);
      expect(qboCheckbox(html)).not.toContain("disabled");
    });

    it("S5: is disabled and greyed out for a viewer, who can still see it", () => {
      const html = render(500000, VIEWER);
      expect(qboCheckbox(html)).toContain("disabled");
      expect(qboLabel(html)).toContain("text-gray-400");
    });

    it("follows setQuickBooksFlag alone, not the Record Payment answers", () => {
      const html = render(500000, { ...ADMIN, setQuickBooksFlag: false });
      expect(qboCheckbox(html)).toContain("disabled");
    });
  });

  // docs/specs/qbo-invoice-07-card-buttons.md §4: the QuickBooks section draws the Create / Update
  // buttons under the checkbox, for whoever the page says may — and for nobody else.
  describe("the QuickBooks invoice buttons", () => {
    const buttons = (html: string) =>
      html.match(/<div[^>]*data-testid="invoice-buttons"[^>]*>/)?.[0];

    it("S1: are drawn for an admin, for this quote, under the checkbox and before the payment schedule", () => {
      const html = render(500000, ADMIN);

      expect(buttons(html)).toContain('data-event-id="evt-1"');
      expect(html.indexOf('data-testid="invoice-buttons"')).toBeGreaterThan(
        html.indexOf("QuickBooks Invoice</span>"),
      );
      expect(html.indexOf('data-testid="invoice-buttons"')).toBeLessThan(
        html.indexOf("Payment Schedule"),
      );
    });

    it("S4: are not drawn for an account manager or a viewer, and the flag is as before", () => {
      const am = render(500000, ACCOUNT_MANAGER);
      expect(buttons(am)).toBeUndefined();
      expect(qboCheckbox(am)).not.toContain("disabled");

      const viewer = render(500000, VIEWER);
      expect(buttons(viewer)).toBeUndefined();
      expect(qboCheckbox(viewer)).toContain("disabled");
    });

    it("S3: follow manageQuickBooksInvoice alone, not the flag and not Record Payment", () => {
      expect(
        buttons(
          render(500000, {
            recordPayment: false,
            editPaymentSchedule: false,
            setQuickBooksFlag: false,
            manageQuickBooksInvoice: true,
          }),
        ),
      ).toBeDefined();
      expect(
        buttons(
          render(500000, {
            recordPayment: true,
            editPaymentSchedule: true,
            setQuickBooksFlag: true,
            manageQuickBooksInvoice: false,
          }),
        ),
      ).toBeUndefined();
    });
  });

  describe("the payment history table", () => {
    it("renders a refund in red with an explicit minus sign", () => {
      mockInstallments.mockReturnValue([installment()]);
      mockPayments.mockReturnValue([
        payment({ id: "a", amountCents: 270000, installmentId: "i1" }),
        payment({ id: "b", amountCents: -270000, installmentId: "i1" }),
      ]);

      const html = render(270000);

      expect(html).toContain("-$2,700.00");
      expect(html).toContain("text-red-600");
    });

    it("S3: the refund reopens the installment it was applied to", () => {
      mockInstallments.mockReturnValue([installment()]);
      mockPayments.mockReturnValue([
        payment({ id: "a", amountCents: 270000, installmentId: "i1" }),
        payment({ id: "b", amountCents: -270000, installmentId: "i1" }),
      ]);

      const html = render(270000);

      expect(html).toContain("Unpaid");
      expect(html).not.toContain("Paid</span>");
    });

    it("S11: labels each row by type rather than printing the stored value", () => {
      mockPayments.mockReturnValue([
        payment({ id: "a", entrySource: "stripe", paymentMethodType: "card" }),
        payment({
          id: "b",
          entrySource: "manual",
          paymentMethodType: "manual_credit_card",
          recordedByUserUuid: "user-7",
        }),
      ]);

      const html = render(500000);

      expect(html).toContain("Stripe");
      expect(html).toContain("Manual Credit Card");
      expect(html).not.toContain("manual_credit_card");
    });

    it("names who recorded a manual row, and Stripe for a webhook row", () => {
      mockPayments.mockReturnValue([
        payment({ id: "a", entrySource: "stripe" }),
        payment({
          id: "b",
          entrySource: "manual",
          paymentMethodType: "check",
          recordedByUserUuid: "user-7",
          reference: "check 1041",
        }),
      ]);

      const html = render(500000);

      expect(html).toContain("Dana Whitfield");
      expect(html).toContain("check 1041");
    });

    it("offers every row for opening, since a row cannot show a whole payment", () => {
      mockPayments.mockReturnValue([payment({ id: "a", amountCents: 200 })]);

      const html = render(500000);

      expect(html).toContain("cursor-pointer");
      expect(html).toContain("Payment details for $2.00 from Krista Timmermans");
    });

    it("stops enumerating Applied To past two pieces instead of widening the column", () => {
      mockInstallments.mockReturnValue([
        installment({ id: "i1", dueDate: "2026-08-31", percentageBps: 3333 }),
        installment({ id: "i2", dueDate: "2026-09-16", percentageBps: 3333 }),
        installment({ id: "i3", dueDate: "2026-10-01", percentageBps: 3334 }),
      ]);
      mockPayments.mockReturnValue([payment({ amountCents: 350000 })]);

      const html = render(300000);

      // Two pieces named, the rest counted: the third installment and the
      // $500 leftover are in the dialog, not in the cell.
      const cell = html.slice(html.indexOf("Payment History"));
      expect(cell).toContain("Due Aug 31, 2026");
      expect(cell).toContain("Due Sep 16, 2026");
      expect(cell).not.toContain("Due Oct 1, 2026");
      expect(cell).toContain("+2 more");
    });

    // docs/specs/accountant-quotes-09-payments-edit-delete-ui.md §3 (1 A): a manual payment can be
    // edited and deleted now, so the line under the table is about Stripe payments alone.
    it("says Stripe payments cannot be edited or deleted, and no longer says corrections are negatives", () => {
      const html = render();
      expect(html).toContain("Stripe payments cannot be edited or deleted.");
      expect(html).not.toContain("record a negative amount");
    });
  });
});

it("recalculates installment dollars when the quote price changes, preserving payments", () => {
  mockInstallments.mockReturnValue([
    installment({ id: "i1", percentageBps: 5000 }),
    installment({ id: "i2", percentageBps: 5000 }),
  ]);
  mockPayments.mockReturnValue([payment({ amountCents: 50000, installmentId: "i1" })]);
  expect(render(100000)).toContain("Paid");
  const updated = render(200000);
  expect(updated).toContain("Partial");
  expect(updated).toContain("$1,000.00");
  expect(updated).toContain("$1,500.00");
});

// docs/specs/payment-schedule-admin-accountant-edit.md §3.4: the Edit schedule button is drawn for
// whoever `can.editPaymentSchedule` says, and for nobody else. The first installment's date is changed
// in its window; nothing is drawn beside the date itself (D9).
describe("BillingTab: editing the payment schedule", () => {
  const marked = installment({
    id: "i1",
    dueDate: "2026-11-26",
    percentageBps: 5000,
    dueOnSigning: true,
  });
  const second = installment({ id: "i2", dueDate: "2027-02-22", percentageBps: 5000 });

  beforeEach(() => {
    vi.clearAllMocks();
    mockInstallments.mockReturnValue([marked, second]);
    mockPayments.mockReturnValue([]);
    mockPerms.mockReturnValue(USER);
    mockCurrencyResolved.mockReturnValue(true);
  });

  it("draws Edit schedule for an admin, enabled", () => {
    const html = render(500000, ADMIN);
    expect(html).toMatch(/<button[^>]*>\s*Edit schedule\s*<\/button>/);
    // React writes a disabled button as disabled="" (the class names carry "disabled:" too).
    expect(html).not.toMatch(/<button[^>]*\sdisabled=""[^>]*>\s*Edit schedule/);
  });

  it("draws nothing beside the first installment's date, even for an admin (D9)", () => {
    const html = render(500000, ADMIN);
    expect(html).not.toContain("Change the date of the first installment");
    expect(html).toContain("Nov 26, 2026");
    // The date cell is the date and nothing else, so its whole name is the date.
    expect(html).toMatch(/<td class="py-2">Nov 26, 2026<\/td>/);
  });

  it("draws neither for an account manager nor a viewer", () => {
    for (const can of [ACCOUNT_MANAGER, VIEWER]) {
      const html = render(500000, can);
      expect(html).not.toContain("Edit schedule");
    }
  });

  it("still shows the schedule itself to everyone", () => {
    const html = render(500000, VIEWER);
    expect(html).toContain("Nov 26, 2026");
    expect(html).toContain("Feb 22, 2027");
  });

  it("holds the button back until the event's currency is known: the save writes it on every row", () => {
    mockCurrencyResolved.mockReturnValue(false);
    const html = render(500000, ADMIN);
    expect(html).toMatch(/<button[^>]*\sdisabled=""[^>]*>\s*Edit schedule\s*<\/button>/);
  });

  it("with no schedule, draws Set up schedule for an admin and keeps the text", () => {
    mockInstallments.mockReturnValue([]);
    const html = render(500000, ADMIN);
    expect(html).toContain("No payment schedule set.");
    expect(html).toMatch(/<button[^>]*>\s*Set up schedule\s*<\/button>/);
    expect(html).not.toContain("Edit schedule");
  });

  it("with no schedule, draws only the text for an account manager", () => {
    mockInstallments.mockReturnValue([]);
    const html = render(500000, ACCOUNT_MANAGER);
    expect(html).toContain("No payment schedule set.");
    expect(html).not.toContain("Set up schedule");
  });

  it("shows On signing, with nothing beside it, for a row that has no date yet (a quote never booked)", () => {
    mockInstallments.mockReturnValue([{ ...marked, dueDate: "" }, second]);
    const html = render(500000, ADMIN);
    expect(html).toMatch(/<td class="py-2">On signing<\/td>/);
  });
});
