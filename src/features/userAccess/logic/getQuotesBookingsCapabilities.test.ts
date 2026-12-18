import { describe, it, expect } from "vitest";
import type { WebRole } from "./determineAccess";
import {
  getQuotesBookingsCapabilities,
  type QuotesBookingsCapabilities,
} from "./getQuotesBookingsCapabilities";

const ME = "user-me";
const SOMEONE_ELSE = "user-other";

type Input = Parameters<typeof getQuotesBookingsCapabilities>[0];

const capsFor = (roles: WebRole[], over: Partial<Input> = {}) =>
  getQuotesBookingsCapabilities({
    roles,
    userId: ME,
    leadZoneIds: [],
    accountManagerZoneIds: [],
    quote: { createdByUserId: SOMEONE_ELSE },
    ...over,
  });

const NOTHING: QuotesBookingsCapabilities = {
  createQuote: false,
  manageQuote: false,
  changeStatus: false,
  refreshAlerts: false,
  sendToClient: false,
  recordPayment: false,
  editPaymentSchedule: false,
  setQuickBooksFlag: false,
  manageQuickBooksInvoice: false,
  seeInvoiceAlerts: false,
  useInternalChat: false,
  openInDashboard: false,
  openAp: false,
};

describe("admin", () => {
  it("can do everything but see the invoice alerts, on any quote", () => {
    expect(capsFor(["admin"])).toEqual({
      createQuote: true,
      manageQuote: true,
      changeStatus: true,
      refreshAlerts: true,
      sendToClient: true,
      recordPayment: true,
      editPaymentSchedule: true,
      setQuickBooksFlag: true,
      manageQuickBooksInvoice: true,
      seeInvoiceAlerts: false,
      useInternalChat: true,
      openInDashboard: true,
      openAp: true,
    });
  });

  it("needs no zones and no ownership", () => {
    const caps = capsFor(["admin"], { userId: null, quote: { createdByUserId: null } });
    expect(caps.manageQuote).toBe(true);
    expect(caps.recordPayment).toBe(true);
    expect(caps.manageQuickBooksInvoice).toBe(true);
  });
});

describe("lead account manager", () => {
  const lead = { leadZoneIds: ["zone-a"], accountManagerZoneIds: ["zone-a", "zone-b"] };

  it("can do everything but record a payment, on a quote they did not create (S2)", () => {
    expect(capsFor(["account_manager"], lead)).toEqual({
      createQuote: true,
      manageQuote: true,
      changeStatus: true,
      refreshAlerts: true,
      sendToClient: true,
      recordPayment: false,
      editPaymentSchedule: false,
      setQuickBooksFlag: true,
      manageQuickBooksInvoice: false,
      seeInvoiceAlerts: false,
      useInternalChat: true,
      openInDashboard: true,
      openAp: false,
    });
  });

  it("can manage their own quote, and still cannot record a payment on it", () => {
    const caps = capsFor(["account_manager"], { ...lead, quote: { createdByUserId: ME } });
    expect(caps.manageQuote).toBe(true);
    expect(caps.recordPayment).toBe(false);
  });
});

describe("junior account manager", () => {
  const junior = { leadZoneIds: [], accountManagerZoneIds: ["zone-b"] };

  it("S3: on someone else's quote cannot manage it or record a payment", () => {
    const caps = capsFor(["account_manager"], junior);
    expect(caps.manageQuote).toBe(false);
    expect(caps.recordPayment).toBe(false);
  });

  it("S3: on someone else's quote can still send it, set the QuickBooks flag and use the chat", () => {
    const caps = capsFor(["account_manager"], junior);
    expect(caps.sendToClient).toBe(true);
    expect(caps.setQuickBooksFlag).toBe(true);
    expect(caps.useInternalChat).toBe(true);
    expect(caps.openInDashboard).toBe(true);
  });

  it("S4: on their own quote can manage it, but still cannot record a payment", () => {
    const caps = capsFor(["account_manager"], { ...junior, quote: { createdByUserId: ME } });
    expect(caps.manageQuote).toBe(true);
    expect(caps.recordPayment).toBe(false);
  });

  it("can create a quote", () => {
    expect(capsFor(["account_manager"], junior).createQuote).toBe(true);
  });

  it("with a bleacher in a zone they cannot access, only the creator may manage the quote", () => {
    const bleacherElsewhere = { eventBleacherZoneIds: ["zone-not-mine"] };
    expect(
      capsFor(["account_manager"], {
        ...junior,
        quote: { createdByUserId: SOMEONE_ELSE, ...bleacherElsewhere },
      }).manageQuote,
    ).toBe(false);
    expect(
      capsFor(["account_manager"], {
        ...junior,
        quote: { createdByUserId: ME, ...bleacherElsewhere },
      }).manageQuote,
    ).toBe(true);
  });

  it("even a lead cannot manage a quote that has a bleacher in a zone they cannot access", () => {
    expect(
      capsFor(["account_manager"], {
        leadZoneIds: ["zone-a"],
        accountManagerZoneIds: ["zone-a"],
        quote: { createdByUserId: SOMEONE_ELSE, eventBleacherZoneIds: ["zone-not-mine"] },
      }).manageQuote,
    ).toBe(false);
  });
});

describe("account manager with no zones", () => {
  it("is treated as a junior: own quotes only", () => {
    expect(capsFor(["account_manager"]).manageQuote).toBe(false);
    expect(capsFor(["account_manager"], { quote: { createdByUserId: ME } }).manageQuote).toBe(true);
  });

  it("cannot manage anything without knowing who they are", () => {
    expect(capsFor(["account_manager"], { userId: null }).manageQuote).toBe(false);
  });
});

describe("viewer (the D1 case)", () => {
  it("S5/S6: cannot create, manage, send, or record a payment — and does not see the button", () => {
    const caps = capsFor(["viewer"]);
    expect(caps.createQuote).toBe(false);
    expect(caps.manageQuote).toBe(false);
    expect(caps.sendToClient).toBe(false);
    expect(caps.recordPayment).toBe(false);
  });

  it("cannot manage even a quote they created, nor with zones that would make an account manager a lead", () => {
    const caps = capsFor(["viewer"], {
      leadZoneIds: ["zone-a"],
      accountManagerZoneIds: ["zone-a"],
      quote: { createdByUserId: ME },
    });
    expect(caps.manageQuote).toBe(false);
    expect(caps.recordPayment).toBe(false);
  });

  // docs/specs/conversations-01-internal-chat.md D1: the viewer has the internal chat now.
  it("S5: cannot change the QuickBooks flag, but can open the dashboard and use the internal chat", () => {
    const caps = capsFor(["viewer"]);
    expect(caps.setQuickBooksFlag).toBe(false);
    expect(caps.useInternalChat).toBe(true);
    expect(caps.openInDashboard).toBe(true);
  });

  it("is all 'no' except Open in Dashboard and the internal chat", () => {
    expect(capsFor(["viewer"])).toEqual({
      ...NOTHING,
      openInDashboard: true,
      useInternalChat: true,
    });
  });
});

describe("the other roles", () => {
  it("maintainer: nothing on the quote, but the dashboard and the internal chat are theirs", () => {
    expect(capsFor(["maintainer"])).toEqual({
      ...NOTHING,
      openInDashboard: true,
      useInternalChat: true,
    });
  });

  it("developer: every capability is 'no' but the internal chat (the backlog chat, conversations-01 §10)", () => {
    expect(capsFor(["developer"])).toEqual({ ...NOTHING, useInternalChat: true });
  });

  it("driver: every capability is 'no'", () => {
    expect(capsFor(["driver"])).toEqual(NOTHING);
  });

  it("no roles at all (the store before sign-in completes): every capability is 'no'", () => {
    expect(capsFor([])).toEqual(NOTHING);
  });

  it("a role the function does not know is 'no' for everything", () => {
    expect(capsFor(["superuser" as WebRole])).toEqual(NOTHING);
  });
});

// docs/specs/accountant-quotes-05-is-qbo-column.md: the accountant changes the QuickBooks Invoice
// flag. docs/specs/accountant-quotes-10-accountant-writes-payments.md adds the payments: they record,
// edit and delete them. docs/specs/accountant-quotes-11-accountant-internal-chat.md adds the internal
// chat, the last cell: the accountant's column is the flag, the payments and the chat.
describe("accountant", () => {
  it("can set the QuickBooks flag, on a quote they did not create", () => {
    expect(capsFor(["accountant"]).setQuickBooksFlag).toBe(true);
  });

  it("can set it on their own quote too, and with no quote at all", () => {
    expect(capsFor(["accountant"], { quote: { createdByUserId: ME } }).setQuickBooksFlag).toBe(
      true,
    );
    expect(capsFor(["accountant"], { quote: undefined }).setQuickBooksFlag).toBe(true);
  });

  it("can record, edit and delete payments, on a quote they did not create", () => {
    expect(capsFor(["accountant"]).recordPayment).toBe(true);
  });

  it("can edit the payment schedule and the date of its first installment (payment-schedule-admin-accountant-edit)", () => {
    expect(capsFor(["accountant"]).editPaymentSchedule).toBe(true);
  });

  it("uses the internal chat on the Messages tab (spec 11)", () => {
    expect(capsFor(["accountant"]).useInternalChat).toBe(true);
  });

  it("creates and updates the QuickBooks invoice, on a quote they did not create (spec qbo-invoice-07)", () => {
    expect(capsFor(["accountant"]).manageQuickBooksInvoice).toBe(true);
  });

  it("sees the invoice alerts (spec qbo-invoice-09)", () => {
    expect(capsFor(["accountant"]).seeInvoiceAlerts).toBe(true);
  });

  it("can change the status of a quote, on a quote they did not create", () => {
    expect(capsFor(["accountant"]).changeStatus).toBe(true);
  });

  it("can do nothing else: the status, the flag, the payments, the payment schedule, the invoice, its alerts, the chat and Open AR are the only 'yes' in their column", () => {
    expect(capsFor(["accountant"])).toEqual({
      ...NOTHING,
      changeStatus: true,
      setQuickBooksFlag: true,
      recordPayment: true,
      editPaymentSchedule: true,
      manageQuickBooksInvoice: true,
      seeInvoiceAlerts: true,
      useInternalChat: true,
      openAp: true,
    });
  });

  it("stays at the status, the flag, the payments, the payment schedule, the invoice, its alerts, the chat and Open AR even with the zones and the ownership that would help a manager", () => {
    expect(
      capsFor(["accountant"], {
        leadZoneIds: ["zone-a"],
        accountManagerZoneIds: ["zone-a"],
        quote: { createdByUserId: ME },
      }),
    ).toEqual({
      ...NOTHING,
      changeStatus: true,
      setQuickBooksFlag: true,
      recordPayment: true,
      editPaymentSchedule: true,
      manageQuickBooksInvoice: true,
      seeInvoiceAlerts: true,
      useInternalChat: true,
      openAp: true,
    });
  });

  it("cannot edit, delete or send a quote — the database refuses any column but the status ones and the flag", () => {
    const caps = capsFor(["accountant"]);
    expect(caps.manageQuote).toBe(false);
    expect(caps.sendToClient).toBe(false);
    expect(caps.createQuote).toBe(false);
    expect(caps.openInDashboard).toBe(false);
  });

  it("is the only role that gains the flag: a viewer, maintainer, developer and driver do not", () => {
    for (const role of ["viewer", "maintainer", "developer", "driver"] as const) {
      expect(capsFor([role]).setQuickBooksFlag, role).toBe(false);
    }
  });
});

// docs/specs/accountant-quotes-06-am-read-only-payments.md: only the roles the database lets write
// payments are shown the button — no other role is. Spec 06 left an admin; after
// docs/specs/accountant-quotes-10-accountant-writes-payments.md an accountant joins, on any quote
// (D1). There is one answer (no "drawn but disabled" state), and it does not depend on the quote.
describe("recordPayment: admin and accountant only", () => {
  const lead = { leadZoneIds: ["zone-a"], accountManagerZoneIds: ["zone-a"] };
  const junior = { leadZoneIds: [], accountManagerZoneIds: ["zone-b"] };
  const own = { quote: { createdByUserId: ME } };
  const others = { quote: { createdByUserId: SOMEONE_ELSE } };

  it("is true for an admin, on any quote", () => {
    expect(capsFor(["admin"], own).recordPayment).toBe(true);
    expect(capsFor(["admin"], others).recordPayment).toBe(true);
  });

  it("is true for an accountant, on any quote: their own, someone else's, and none at all (D1)", () => {
    expect(capsFor(["accountant"], own).recordPayment).toBe(true);
    expect(capsFor(["accountant"], others).recordPayment).toBe(true);
    expect(capsFor(["accountant"], { quote: undefined }).recordPayment).toBe(true);
  });

  it("is false for a lead account manager, on their own quote and on someone else's", () => {
    expect(capsFor(["account_manager"], { ...lead, ...own }).recordPayment).toBe(false);
    expect(capsFor(["account_manager"], { ...lead, ...others }).recordPayment).toBe(false);
  });

  it("is false for a junior account manager, on their own quote and on someone else's", () => {
    expect(capsFor(["account_manager"], { ...junior, ...own }).recordPayment).toBe(false);
    expect(capsFor(["account_manager"], { ...junior, ...others }).recordPayment).toBe(false);
  });

  it("is false for an account manager with no zones, and with no quote at all", () => {
    expect(capsFor(["account_manager"], own).recordPayment).toBe(false);
    expect(capsFor(["account_manager"], { quote: undefined }).recordPayment).toBe(false);
  });

  it.each(["viewer", "maintainer", "developer", "driver"] as const)(
    "is false for a %s, even on a quote they created",
    (role) => {
      expect(capsFor([role], own).recordPayment).toBe(false);
      expect(capsFor([role], others).recordPayment).toBe(false);
    },
  );

  it("follows the admin right when a user holds several roles", () => {
    expect(capsFor(["admin", "account_manager"], others).recordPayment).toBe(true);
    expect(capsFor(["admin", "viewer"], others).recordPayment).toBe(true);
    expect(capsFor(["account_manager", "viewer"], own).recordPayment).toBe(false);
  });

  it("follows the accountant right when a user holds several roles", () => {
    expect(capsFor(["account_manager", "accountant"], own).recordPayment).toBe(true);
    expect(capsFor(["account_manager", "accountant"], others).recordPayment).toBe(true);
    expect(capsFor(["viewer", "accountant"], others).recordPayment).toBe(true);
    expect(capsFor(["admin", "accountant"], others).recordPayment).toBe(true);
  });

  it("is not tied to manageQuote: an account manager manages their own quote and still cannot record", () => {
    const caps = capsFor(["account_manager"], { ...junior, ...own });
    expect(caps.manageQuote).toBe(true);
    expect(caps.recordPayment).toBe(false);
  });

  it("is not tied to manageQuote the other way either: an accountant records and cannot manage the quote", () => {
    const caps = capsFor(["accountant"], others);
    expect(caps.manageQuote).toBe(false);
    expect(caps.recordPayment).toBe(true);
  });

  it("is gone as a separate 'drawn' answer: showRecordPayment no longer exists", () => {
    expect(Object.keys(capsFor(["admin"]))).not.toContain("showRecordPayment");
  });
});

// docs/specs/accountant-quotes-11-accountant-internal-chat.md §3: the Messages tab shows the chat to
// the roles that may use it, and the message that stands in for it to everyone else. The rule lives in
// getInternalChatCapabilities (its own test holds the whole table); this is the cell as the card sees it.
describe("useInternalChat: every role that syncs events (conversations-01 D1)", () => {
  it.each(["admin", "account_manager", "accountant", "viewer", "maintainer"] as const)(
    "is true for the %s role",
    (role) => {
      expect(capsFor([role]).useInternalChat).toBe(true);
      expect(capsFor([role], { quote: undefined }).useInternalChat).toBe(true);
    },
  );

  it("is true for the developer, for the backlog chat (conversations-01 §10)", () => {
    expect(capsFor(["developer"]).useInternalChat).toBe(true);
  });

  it("is false for the driver, who has no web chat yet", () => {
    expect(capsFor(["driver"]).useInternalChat).toBe(false);
  });

  it("is false with no roles, and for a role the function does not know", () => {
    expect(capsFor([]).useInternalChat).toBe(false);
    expect(capsFor(["superuser" as WebRole]).useInternalChat).toBe(false);
  });
});

// docs/specs/qbo-invoice-07-card-buttons.md §3: the Create invoice and Update invoice buttons are
// drawn for an admin or an accountant, on any quote; nobody else is shown them (not disabled, not
// drawn). Like recordPayment it is neither the owner rule nor manageQuote.
describe("manageQuickBooksInvoice: admin and accountant only", () => {
  const lead = { leadZoneIds: ["zone-a"], accountManagerZoneIds: ["zone-a"] };
  const own = { quote: { createdByUserId: ME } };
  const others = { quote: { createdByUserId: SOMEONE_ELSE } };

  it("is true for an admin, on any quote and on none", () => {
    expect(capsFor(["admin"], own).manageQuickBooksInvoice).toBe(true);
    expect(capsFor(["admin"], others).manageQuickBooksInvoice).toBe(true);
    expect(capsFor(["admin"], { quote: undefined }).manageQuickBooksInvoice).toBe(true);
  });

  it("is true for an accountant, on any quote and on none", () => {
    expect(capsFor(["accountant"], own).manageQuickBooksInvoice).toBe(true);
    expect(capsFor(["accountant"], others).manageQuickBooksInvoice).toBe(true);
    expect(capsFor(["accountant"], { quote: undefined }).manageQuickBooksInvoice).toBe(true);
  });

  it("is false for an account manager, lead or not, on their own quote and on someone else's", () => {
    expect(capsFor(["account_manager"], own).manageQuickBooksInvoice).toBe(false);
    expect(capsFor(["account_manager"], others).manageQuickBooksInvoice).toBe(false);
    expect(capsFor(["account_manager"], { ...lead, ...own }).manageQuickBooksInvoice).toBe(false);
    expect(capsFor(["account_manager"], { ...lead, ...others }).manageQuickBooksInvoice).toBe(
      false,
    );
  });

  it.each(["viewer", "maintainer", "developer", "driver"] as const)(
    "is false for a %s, even on a quote they created",
    (role) => {
      expect(capsFor([role], own).manageQuickBooksInvoice).toBe(false);
      expect(capsFor([role], others).manageQuickBooksInvoice).toBe(false);
    },
  );

  it("is false with no roles, and for a role the function does not know", () => {
    expect(capsFor([]).manageQuickBooksInvoice).toBe(false);
    expect(capsFor(["superuser" as WebRole]).manageQuickBooksInvoice).toBe(false);
  });

  it("follows the admin or accountant right when a user holds several roles", () => {
    expect(capsFor(["account_manager", "accountant"], others).manageQuickBooksInvoice).toBe(true);
    expect(capsFor(["viewer", "accountant"], others).manageQuickBooksInvoice).toBe(true);
    expect(capsFor(["admin", "viewer"], others).manageQuickBooksInvoice).toBe(true);
    expect(capsFor(["account_manager", "viewer"], own).manageQuickBooksInvoice).toBe(false);
  });

  it("is not tied to the flag or to manageQuote: an account manager has both and still cannot", () => {
    const caps = capsFor(["account_manager"], own);
    expect(caps.setQuickBooksFlag).toBe(true);
    expect(caps.manageQuote).toBe(true);
    expect(caps.manageQuickBooksInvoice).toBe(false);
  });
});

// docs/specs/qbo-invoice-09-banner.md §4: the red notice on a quote whose QuickBooks invoice needs
// attention is drawn for an accountant, on any quote. An admin who is not an accountant sees none;
// roles are additive, so one who is also an accountant does.
describe("seeInvoiceAlerts: accountant only", () => {
  const lead = { leadZoneIds: ["zone-a"], accountManagerZoneIds: ["zone-a"] };
  const own = { quote: { createdByUserId: ME } };
  const others = { quote: { createdByUserId: SOMEONE_ELSE } };

  it("is true for an accountant, on any quote and on none", () => {
    expect(capsFor(["accountant"], own).seeInvoiceAlerts).toBe(true);
    expect(capsFor(["accountant"], others).seeInvoiceAlerts).toBe(true);
    expect(capsFor(["accountant"], { quote: undefined }).seeInvoiceAlerts).toBe(true);
  });

  it("is true for an admin who is also an accountant", () => {
    expect(capsFor(["admin", "accountant"], others).seeInvoiceAlerts).toBe(true);
    expect(capsFor(["accountant", "admin"], own).seeInvoiceAlerts).toBe(true);
  });

  it("is false for an admin alone, though they can create and update the invoice", () => {
    const caps = capsFor(["admin"], others);
    expect(caps.manageQuickBooksInvoice).toBe(true);
    expect(caps.seeInvoiceAlerts).toBe(false);
    expect(capsFor(["admin"], own).seeInvoiceAlerts).toBe(false);
    expect(capsFor(["admin"], { quote: undefined }).seeInvoiceAlerts).toBe(false);
  });

  it("is false for an account manager, lead or not, on their own quote and on someone else's", () => {
    expect(capsFor(["account_manager"], own).seeInvoiceAlerts).toBe(false);
    expect(capsFor(["account_manager"], others).seeInvoiceAlerts).toBe(false);
    expect(capsFor(["account_manager"], { ...lead, ...own }).seeInvoiceAlerts).toBe(false);
    expect(capsFor(["account_manager"], { ...lead, ...others }).seeInvoiceAlerts).toBe(false);
  });

  it.each(["viewer", "developer", "driver", "maintainer"] as const)(
    "is false for a %s, even on a quote they created",
    (role) => {
      expect(capsFor([role], own).seeInvoiceAlerts).toBe(false);
      expect(capsFor([role], others).seeInvoiceAlerts).toBe(false);
    },
  );

  it("is false with no roles, and for a role the function does not know", () => {
    expect(capsFor([]).seeInvoiceAlerts).toBe(false);
    expect(capsFor(["superuser" as WebRole]).seeInvoiceAlerts).toBe(false);
  });

  it("follows the accountant right when a user holds several roles", () => {
    expect(capsFor(["account_manager", "accountant"], others).seeInvoiceAlerts).toBe(true);
    expect(capsFor(["viewer", "accountant"], others).seeInvoiceAlerts).toBe(true);
    expect(capsFor(["account_manager", "viewer"], own).seeInvoiceAlerts).toBe(false);
    expect(capsFor(["admin", "viewer"], others).seeInvoiceAlerts).toBe(false);
  });

  it("is not tied to manageQuickBooksInvoice: an admin has that and not this", () => {
    expect(capsFor(["admin"]).manageQuickBooksInvoice).toBe(true);
    expect(capsFor(["admin"]).seeInvoiceAlerts).toBe(false);
  });
});

describe("roles are additive", () => {
  it("admin + viewer: admin's rights", () => {
    expect(capsFor(["admin", "viewer"])).toEqual(capsFor(["admin"]));
  });

  it("account manager + viewer: the account manager's rules, owner rule included", () => {
    expect(capsFor(["account_manager", "viewer"])).toEqual(capsFor(["account_manager"]));
    expect(capsFor(["account_manager", "viewer"]).manageQuote).toBe(false);
    expect(
      capsFor(["account_manager", "viewer"], { quote: { createdByUserId: ME } }).manageQuote,
    ).toBe(true);
  });

  it("account manager + accountant: what the account manager has, the status of any quote, the payments, the payment schedule, the invoice and its alerts", () => {
    expect(capsFor(["account_manager", "accountant"])).toEqual({
      ...capsFor(["account_manager"]),
      changeStatus: true,
      recordPayment: true,
      editPaymentSchedule: true,
      manageQuickBooksInvoice: true,
      seeInvoiceAlerts: true,
      openAp: true,
    });
  });

  it("viewer + accountant: the status, the flag, the payments, the payment schedule, the invoice, its alerts, the chat and the dashboard, still no create, manage or send", () => {
    expect(capsFor(["viewer", "accountant"])).toEqual({
      ...NOTHING,
      openInDashboard: true,
      changeStatus: true,
      setQuickBooksFlag: true,
      recordPayment: true,
      editPaymentSchedule: true,
      manageQuickBooksInvoice: true,
      seeInvoiceAlerts: true,
      useInternalChat: true,
      openAp: true,
    });
  });
});

describe("no quote (the list)", () => {
  it("createQuote does not depend on a quote", () => {
    expect(
      getQuotesBookingsCapabilities({
        roles: ["account_manager"],
        userId: ME,
        leadZoneIds: [],
        accountManagerZoneIds: [],
      }).createQuote,
    ).toBe(true);
    expect(
      getQuotesBookingsCapabilities({
        roles: ["viewer"],
        userId: ME,
        leadZoneIds: [],
        accountManagerZoneIds: [],
      }).createQuote,
    ).toBe(false);
  });
});

// Open AR, the header button of the quote card that opens the booking's invoice page
// (/accountant/invoice) in a new tab. It follows the page's own access rule (accessConfig), so an
// admin and an accountant are shown it and no other role is. Not tied to the quote.
describe("openAp: admin and accountant only", () => {
  const own = { quote: { createdByUserId: ME } };
  const others = { quote: { createdByUserId: SOMEONE_ELSE } };

  it.each(["admin", "accountant"] as const)(
    "is true for the %s role, on any quote and on none",
    (role) => {
      expect(capsFor([role], own).openAp).toBe(true);
      expect(capsFor([role], others).openAp).toBe(true);
      expect(capsFor([role], { quote: undefined }).openAp).toBe(true);
    },
  );

  it.each(["account_manager", "viewer", "maintainer", "developer", "driver"] as const)(
    "is false for the %s role, even on a quote they created",
    (role) => {
      expect(capsFor([role], own).openAp).toBe(false);
      expect(capsFor([role], others).openAp).toBe(false);
    },
  );

  it("is false for an account manager with the zones of a lead", () => {
    expect(
      capsFor(["account_manager"], { leadZoneIds: ["zone-a"], accountManagerZoneIds: ["zone-a"] })
        .openAp,
    ).toBe(false);
  });

  it("follows the admin or accountant right when a user holds several roles", () => {
    expect(capsFor(["account_manager", "accountant"], others).openAp).toBe(true);
    expect(capsFor(["viewer", "admin"], others).openAp).toBe(true);
    expect(capsFor(["account_manager", "viewer"], own).openAp).toBe(false);
  });

  it("is false with no roles, and for a role the function does not know", () => {
    expect(capsFor([]).openAp).toBe(false);
    expect(capsFor(["superuser" as WebRole]).openAp).toBe(false);
  });
});

// docs/specs/payment-schedule-admin-accountant-edit.md §3.1: one flag for the Edit schedule button and
// the first-date field of the editor window. An admin or an accountant, on any quote, not tied to the
// owner; no other role is shown either.
describe("editPaymentSchedule: admin and accountant only", () => {
  const lead = { leadZoneIds: ["zone-a"], accountManagerZoneIds: ["zone-a"] };
  const junior = { leadZoneIds: [], accountManagerZoneIds: ["zone-b"] };
  const own = { quote: { createdByUserId: ME } };
  const others = { quote: { createdByUserId: SOMEONE_ELSE } };

  it("is true for an admin, on any quote", () => {
    expect(capsFor(["admin"], own).editPaymentSchedule).toBe(true);
    expect(capsFor(["admin"], others).editPaymentSchedule).toBe(true);
    expect(capsFor(["admin"], { quote: undefined }).editPaymentSchedule).toBe(true);
  });

  it("is true for an accountant, on any quote", () => {
    expect(capsFor(["accountant"], own).editPaymentSchedule).toBe(true);
    expect(capsFor(["accountant"], others).editPaymentSchedule).toBe(true);
    expect(capsFor(["accountant"], { quote: undefined }).editPaymentSchedule).toBe(true);
  });

  it("is true for a user who holds both roles, and for an account manager who is also an accountant", () => {
    expect(capsFor(["admin", "accountant"]).editPaymentSchedule).toBe(true);
    expect(capsFor(["account_manager", "accountant"], junior).editPaymentSchedule).toBe(true);
  });

  it("is false for an account manager, lead or junior, on their own quote and on someone else's", () => {
    expect(capsFor(["account_manager"], { ...lead, ...own }).editPaymentSchedule).toBe(false);
    expect(capsFor(["account_manager"], { ...lead, ...others }).editPaymentSchedule).toBe(false);
    expect(capsFor(["account_manager"], { ...junior, ...own }).editPaymentSchedule).toBe(false);
    expect(capsFor(["account_manager"], { ...junior, ...others }).editPaymentSchedule).toBe(false);
  });

  it("is false for a viewer, maintainer, developer, driver, no roles and an unknown role", () => {
    for (const role of ["viewer", "maintainer", "developer", "driver"] as const) {
      expect(capsFor([role]).editPaymentSchedule, role).toBe(false);
    }
    expect(capsFor([]).editPaymentSchedule).toBe(false);
    expect(capsFor(["superuser" as WebRole]).editPaymentSchedule).toBe(false);
  });
});

// docs: the status button on the Contract tab (QuoteStatusButton). Admin and account manager keep
// the owner rule (it is manageQuote's); an accountant changes the status of any quote, because the
// database lets them change the status columns of any event.
describe("changeStatus: manageQuote's rule, plus the accountant", () => {
  const junior = { leadZoneIds: [], accountManagerZoneIds: ["zone-b"] };
  const own = { quote: { createdByUserId: ME } };
  const others = { quote: { createdByUserId: SOMEONE_ELSE } };

  it("is true for an admin, on any quote", () => {
    expect(capsFor(["admin"], own).changeStatus).toBe(true);
    expect(capsFor(["admin"], others).changeStatus).toBe(true);
  });

  it("is true for an accountant, on any quote: their own, someone else's, and none at all", () => {
    expect(capsFor(["accountant"], own).changeStatus).toBe(true);
    expect(capsFor(["accountant"], others).changeStatus).toBe(true);
    expect(capsFor(["accountant"], { quote: undefined }).changeStatus).toBe(true);
  });

  it("is an account manager's on their own quote only — manageQuote's owner rule", () => {
    expect(capsFor(["account_manager"], { ...junior, ...own }).changeStatus).toBe(true);
    expect(capsFor(["account_manager"], { ...junior, ...others }).changeStatus).toBe(false);
  });

  it("follows the accountant right when a user holds several roles", () => {
    expect(capsFor(["account_manager", "accountant"], { ...junior, ...others }).changeStatus).toBe(
      true,
    );
    expect(capsFor(["viewer", "accountant"], others).changeStatus).toBe(true);
  });

  it("is false for a viewer, maintainer, developer and driver, even on a quote they created", () => {
    for (const role of ["viewer", "maintainer", "developer", "driver"] as const) {
      expect(capsFor([role], own).changeStatus, role).toBe(false);
    }
  });

  it("is not tied to manageQuote the other way: an accountant changes the status and cannot manage the quote", () => {
    const caps = capsFor(["accountant"], others);
    expect(caps.manageQuote).toBe(false);
    expect(caps.changeStatus).toBe(true);
  });
});

// An accountant's device does not sync Alerts, UserAlerts or BleacherEvents, so the alert cascade
// that follows a status change runs only where the device holds them: an admin's and an account
// manager's. Not tied to changeStatus: an accountant changes the status and does not refresh.
describe("refreshAlerts: admin and account manager only", () => {
  const others = { quote: { createdByUserId: SOMEONE_ELSE } };

  it("is true for an admin and for an account manager, on any quote", () => {
    expect(capsFor(["admin"], others).refreshAlerts).toBe(true);
    expect(capsFor(["account_manager"], others).refreshAlerts).toBe(true);
    expect(capsFor(["account_manager"], { quote: undefined }).refreshAlerts).toBe(true);
  });

  it("is false for an accountant, who changes the status all the same", () => {
    const caps = capsFor(["accountant"], others);
    expect(caps.changeStatus).toBe(true);
    expect(caps.refreshAlerts).toBe(false);
  });

  it("is true when a user is an accountant and also an account manager or an admin", () => {
    expect(capsFor(["account_manager", "accountant"], others).refreshAlerts).toBe(true);
    expect(capsFor(["admin", "accountant"], others).refreshAlerts).toBe(true);
  });

  it.each(["viewer", "maintainer", "developer", "driver"] as const)("is false for a %s", (role) => {
    expect(capsFor([role], others).refreshAlerts).toBe(false);
  });
});
