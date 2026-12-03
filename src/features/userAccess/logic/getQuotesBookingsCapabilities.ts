import { canAccessPath } from "../accessConfig";
import { canEditOwnedEntity } from "./canEditOwnedEntity";
import type { WebRole } from "./determineAccess";
import { getInternalChatCapabilities } from "./getInternalChatCapabilities";

/** Every role the app knows. `satisfies` makes a new WebRole fail to compile until it is listed. */
const KNOWN_ROLES = {
  admin: true,
  account_manager: true,
  developer: true,
  viewer: true,
  driver: true,
  maintainer: true,
  accountant: true,
} satisfies Record<WebRole, true>;

const isKnownRole = (role: string): role is WebRole => Object.hasOwn(KNOWN_ROLES, role);

/**
 * "Can this user do X?" for the quote card (/quotes-bookings/{id}) and the list
 * (/quotes-bookings) — the one place that answers it. Components read the answers and never ask
 * who the user is.
 *
 * Roles are additive: a user holding several gets what any of them gives. A role this function
 * does not know gets nothing. docs/specs/accountant-quotes-03-capabilities.md
 */
export type QuotesBookingsCapabilities = {
  /** The list's "+ Create Quote". */
  createQuote: boolean;
  /** The card's Edit and Delete, for one quote. The owner rule applies to an account manager. */
  manageQuote: boolean;
  /**
   * The status button on the Contract tab (QuoteStatusButton): clickable when true, a plain badge
   * when false. Whoever manages the quote (admin, and an account manager on their own quote), and
   * an accountant on any quote — the database lets an accountant change the status columns of any
   * event and no other (guard_events_accountant_columns, migration 20261202130000).
   */
  changeStatus: boolean;
  /**
   * Whether a status change re-runs the alert cascade (triage) on this device. An admin's and an
   * account manager's device holds Alerts, UserAlerts and BleacherEvents; an accountant's does not
   * (br_powersync sync_rules.yaml, "Deliberately not synced"), and the cascade run there would
   * upload alerts built from an empty picture of the event. Known gap: nothing else re-derives
   * an event's alerts (/api/cron/alerts only handles Work Tracker Still in Draft), so the ones that
   * depend on the status (double booking, bleacher transportation) stay as they were until staff
   * next save the event.
   */
  refreshAlerts: boolean;
  /**
   * Send To Client. Any admin or account manager, on any quote: review-gating was disabled per
   * boss feedback, so it does not follow the owner rule.
   */
  sendToClient: boolean;
  /**
   * "+ Record Payment", and with it Edit and Delete on a manual payment: drawn when true, not drawn
   * when false — there is no disabled state. An admin or an accountant, on any quote: the database
   * refuses every other role, so none is shown the button
   * (docs/specs/accountant-quotes-06-am-read-only-payments.md,
   * docs/specs/accountant-quotes-10-accountant-writes-payments.md).
   */
  recordPayment: boolean;
  /**
   * The Billing tab's Edit schedule, and the date field of the first row in the Edit Payment
   * Schedule window (where the first installment's date is changed): drawn when true, not drawn
   * when false. An admin or an accountant, on any quote: the database lets exactly these two
   * roles change that date (guard_payment_installments_first_date) and the accountant write the
   * schedule (docs/specs/payment-schedule-admin-accountant-edit.md §3.1).
   */
  editPaymentSchedule: boolean;
  /**
   * The QuickBooks Invoice checkbox. Bookkeeping, so not tied to the quote's owner: an admin, an
   * account manager or an accountant, on any quote.
   */
  setQuickBooksFlag: boolean;
  /**
   * The Billing tab's Create invoice and Update invoice: drawn when true, not drawn when false.
   * An admin or an accountant, on a quote of any office
   * (docs/specs/qbo-invoice-07-card-buttons.md §3).
   */
  manageQuickBooksInvoice: boolean;
  /**
   * The red banner on a quote whose QuickBooks invoice needs attention: drawn when true, not drawn
   * when false. An accountant, on any quote — an admin who is not an accountant is not shown it,
   * though they can create and update the invoice (docs/specs/qbo-invoice-09-banner.md §4).
   */
  seeInvoiceAlerts: boolean;
  /**
   * The Messages tab's internal chat. Delegates to getInternalChatCapabilities, so the rule — an
   * admin, an account manager or an accountant — lives in one place
   * (docs/specs/accountant-quotes-11-accountant-internal-chat.md).
   */
  useInternalChat: boolean;
  /** Open in Dashboard. */
  openInDashboard: boolean;
  /**
   * Open AR, the header button that opens the booking's invoice page (/accountant/invoice) in a new
   * tab: drawn when true, not drawn when false. An admin or an accountant, on any quote — whoever
   * the invoice page itself lets in, so the button never leads to a page that turns the user away.
   */
  openAp: boolean;
};

export function getQuotesBookingsCapabilities(input: {
  roles: WebRole[];
  userId: string | null;
  leadZoneIds: string[];
  accountManagerZoneIds: string[];
  /** The quote on the card. The list has none and reads only `createQuote`. */
  quote?: {
    createdByUserId?: string | null;
    /** Zones of the bleachers on the quote; the card passes none today. */
    eventBleacherZoneIds?: string[];
  };
}): QuotesBookingsCapabilities {
  const { userId, leadZoneIds, accountManagerZoneIds, quote } = input;
  // A role this function does not know gives nothing (and must not reach the access config).
  const roles = input.roles.filter(isKnownRole);

  const isAdmin = roles.includes("admin");
  const isAccountManager = roles.includes("account_manager");
  const isStaff = isAdmin || isAccountManager;
  const isAccountant = roles.includes("accountant");

  const manageQuote = canEditOwnedEntity({
    isAdmin,
    isNew: false,
    // Without this a caller who is neither admin nor account manager would fall to the shared
    // function's last branch ("non-AM callers, backwards compat") and be allowed.
    canCreate: isStaff,
    isAccountManager,
    leadZoneIds,
    accountManagerZoneIds,
    createdByUserId: quote?.createdByUserId,
    assignedUserId: quote?.createdByUserId,
    userId,
    eventBleacherZoneIds: quote?.eventBleacherZoneIds,
  });

  return {
    createQuote: isStaff,
    manageQuote,
    // manageQuote's owner rule for an admin and an account manager; an accountant is not tied to
    // the quote's owner (and gains nothing else from this: manageQuote stays false for them).
    changeStatus: manageQuote || isAccountant,
    refreshAlerts: isStaff,
    sendToClient: isStaff,
    // Who the database lets write PaymentHistory (payment_history_insert and _update): an admin or
    // an accountant, not tied to the quote's owner and not to manageQuote.
    recordPayment: isAdmin || isAccountant,
    // Who the database lets write the whole payment schedule and move its first date: an admin or an
    // accountant, not tied to the quote's owner and not to manageQuote.
    editPaymentSchedule: isAdmin || isAccountant,
    // The one cell the accountant has: the database lets them change Events.is_qbo and no other
    // column (docs/specs/accountant-quotes-05-is-qbo-column.md).
    setQuickBooksFlag: isStaff || isAccountant,
    // The route behind the buttons admits an admin or an accountant (requireAdminOrAccountant), on
    // any quote: not the owner rule, not manageQuote, and not the flag an account manager also has.
    manageQuickBooksInvoice: isAdmin || isAccountant,
    // Accountants only: the alerts are theirs to act on, so an admin alone is not shown them.
    seeInvoiceAlerts: isAccountant,
    useInternalChat: getInternalChatCapabilities({ roles, isSubscribed: false }).useInternalChat,
    openInDashboard: canAccessPath(roles, "/dashboard"),
    openAp: canAccessPath(roles, "/accountant/invoice"),
  };
}
