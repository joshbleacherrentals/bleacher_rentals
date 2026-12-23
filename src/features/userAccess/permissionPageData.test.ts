import { describe, expect, it } from "vitest";
import { canSendEmail } from "./logic/canSendEmail";
import type { WebRole } from "./logic/determineAccess";
import { PERMISSIONS, ROLE_DESCRIPTIONS, ROLE_LABELS, ROLE_ORDER } from "./permissionPageData";

describe("permission matrix", () => {
  const roles = Object.keys(ROLE_LABELS);

  // ROLE_ORDER is a plain WebRole[], so the compiler does not notice a role
  // missing from it — the role would exist but have no column on /permissions.
  it("lists every role on the page, exactly once", () => {
    expect([...ROLE_ORDER].sort()).toEqual([...roles].sort());
  });

  it("describes every role", () => {
    expect(Object.keys(ROLE_DESCRIPTIONS).sort()).toEqual([...roles].sort());
  });

  it("answers for every role in every permission", () => {
    for (const entry of PERMISSIONS) {
      expect(Object.keys(entry.roles).sort(), entry.label).toEqual([...roles].sort());
    }
  });

  // docs/specs/accountant-work-trackers.md: the accountant has the Work Trackers pages and the
  // payment modal, and nothing else. Widening that is a separate, approved change — and it
  // should have to edit this test on purpose.
  describe("accountant (Stage 2: Work Trackers)", () => {
    const accountant = (label: string) =>
      PERMISSIONS.find((p) => p.label === label)?.roles.accountant;

    it("is only granted Work Trackers, the driver payment rows, the Backlog, Accounts Receivable, Quotes & Bookings, payments, the QuickBooks invoice and its alerts, the internal chat, Companies & Contacts and their Allô calls and texts, Vendors, Blocked Emails, Edit Team Members, Quote Types, the status of a quote, the read of repairs, and their own theme", () => {
      const granted = PERMISSIONS.filter((p) => p.roles.accountant.level !== "none").map(
        (p) => p.label,
      );
      expect(granted.sort()).toEqual([
        "Accounts Receivable",
        "Appearance (light or dark theme)", // a display choice of their own, open to every web role
        "Ask Claude About Our Data", // docs/specs/analytics-mcp.md D2: open to every active account
        "Backlog / Tickets", // the Backlog page (Request a Feature): submits and edits tickets, no delete
        "Bleacher ROI", // docs/specs/accountant-roi-05-tab.md: the ROI tab of the Accountant page
        "Blocked Customer Emails",
        "Calls and Texts from Allô", // read-only, approved 2026-12-07
        "Collection KPIs", // docs/specs/accountant-kpi.md: the KPI tab of the Accountant page
        "Collections",
        "Companies & Contacts",
        "Driver Audit",
        "Driver Payments & QuickBooks Bills",
        "Driver Week Paid / Unpaid",
        "Edit Team Members",
        "Email Attachments", // whoever opens an email opens its files (canOpenContactEmails)
        "Event Chat",
        "Events",
        "GPS Proof of Delivery", // shown read-only on the work trackers they open
        "Payment History",
        "Payment Schedule", // docs/specs/payment-schedule-admin-accountant-edit.md: Edit schedule on Billing
        "Pull Emails from Gmail",
        "QuickBooks Invoice (create and update)",
        "QuickBooks Invoice Alerts",
        "QuickBooks Invoice Flag",
        "Quote Files",
        "Quote Status", // the status button on the quote card: admin, AM on their own quotes, accountant
        "Quote Types",
        "Record a Payment",
        "Repairs & Maintenance", // docs/specs/accountant-roi-01-access.md: read for the ROI tab, no page
        "Send Emails",
        "Signing Likelihood", // read: sees the value on a quote, changes nothing
        "Vendors",
        "Work Trackers",
      ]);
    });

    // docs/specs/accountant-quotes-04-accountant-quote-access.md: the accountant opens the list and
    // any quote, read-only, plus the Files tab. The QuickBooks flag (05), the payments (10) and the
    // internal chat (11) came with later specs, each of which edited this test on purpose.
    describe("Quotes & Bookings, read-only", () => {
      it("reads events and payments, and changes neither", () => {
        for (const label of ["Events", "Payment History"]) {
          expect(accountant(label)?.level, label).toBe("read");
        }
        expect(accountant("Events")?.note).toMatch(/cannot create, edit, delete or send/i);
      });

      // docs/specs/accountant-quotes-05-is-qbo-column.md: the QuickBooks flag is what an accountant
      // changes on a quote or booking itself, and the database refuses every other change; since
      // docs/specs/accountant-quotes-10-accountant-writes-payments.md the payments are the other thing.
      it("ticks the QuickBooks Invoice Flag — apart from the status and payments, the only thing it can change on a quote", () => {
        const flag = accountant("QuickBooks Invoice Flag");
        expect(flag?.level).toBe("full");
        expect(flag?.note).toMatch(/any quote or booking, deleted ones included/i);
        expect(flag?.note).toMatch(
          /apart from the status, payments and the payment schedule \(see those rows\)/i,
        );
        expect(flag?.note).toMatch(/only thing an accountant can change/i);
        expect(flag?.note).toMatch(/database refuses every other change/i);
      });

      it("says so in the Events row and in the role description", () => {
        expect(accountant("Events")?.note).toMatch(/QuickBooks Invoice Flag/);
        expect(ROLE_DESCRIPTIONS.accountant).toMatch(/QuickBooks Invoice Flag/);
      });

      it("records payments (spec 10) and uses the internal chat (spec 11)", () => {
        expect(accountant("Record a Payment")?.level).toBe("full");
        expect(accountant("Event Chat")?.level).toBe("custom");
      });

      it("has a Quote Files row: full for an admin, an account manager and an accountant; custom for a viewer", () => {
        const files = PERMISSIONS.find((p) => p.label === "Quote Files");
        expect(files?.category).toBe("Day to Day Operations");
        expect(Object.keys(files?.roles ?? {}).sort()).toEqual([...roles].sort());
        const levels = Object.fromEntries(
          Object.entries(files?.roles ?? {}).map(([role, access]) => [role, access.level]),
        );
        expect(levels).toEqual({
          admin: "full",
          account_manager: "full",
          accountant: "full",
          viewer: "custom",
          developer: "none",
          driver: "none",
          maintainer: "none",
        });
        // The matrix describes what is: a viewer's rights on this tab are wider than on the quote.
        expect(files?.roles.viewer.note).toMatch(/does not check the role/i);
      });
    });

    it("has a Send To Client row: full for an admin and an account manager, none for everyone else", () => {
      const row = PERMISSIONS.find((p) => p.label === "Send To Client");
      expect(row?.category).toBe("Day to Day Operations");
      expect(Object.keys(row?.roles ?? {}).sort()).toEqual([...roles].sort());
      const levels = Object.fromEntries(
        Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
      );
      expect(levels).toEqual({
        admin: "full",
        account_manager: "full",
        accountant: "none",
        viewer: "none",
        developer: "none",
        driver: "none",
        maintainer: "none",
      });
      for (const role of ["admin", "account_manager"] as const) {
        expect(row?.roles[role].note).toMatch(
          /To, Cc and Bcc addresses, the subject, the text of the message .* and the attachments/i,
        );
        expect(row?.roles[role].note).toMatch(/quote PDF always stays attached/i);
      }
    });

    // The Booked button on a booked quote's Contract tab (BookedAtButton): it follows Edit and
    // Delete's rule, so an account manager changes the date only on a quote they created.
    it("has a Booked Date row: full for an admin, custom for an account manager, none for everyone else", () => {
      const row = PERMISSIONS.find((p) => p.label === "Booked Date");
      expect(row?.category).toBe("Day to Day Operations");
      expect(Object.keys(row?.roles ?? {}).sort()).toEqual([...roles].sort());
      const levels = Object.fromEntries(
        Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
      );
      expect(levels).toEqual({
        admin: "full",
        account_manager: "custom",
        accountant: "none",
        viewer: "none",
        developer: "none",
        driver: "none",
        maintainer: "none",
      });
      expect(row?.roles.account_manager.note).toMatch(/only .* they created/i);
      expect(row?.description).toMatch(/12:00/);
    });

    // The status button on the Contract tab (QuoteStatusButton): Edit and Delete's rule for an
    // account manager, any quote for an admin and for an accountant (the database lets an accountant
    // change the status columns of any event).
    it("has a Quote Status row: full for an admin and an accountant, custom for an account manager, none for everyone else", () => {
      const row = PERMISSIONS.find((p) => p.label === "Quote Status");
      expect(row?.category).toBe("Day to Day Operations");
      expect(Object.keys(row?.roles ?? {}).sort()).toEqual([...roles].sort());
      const levels = Object.fromEntries(
        Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
      );
      expect(levels).toEqual({
        admin: "full",
        account_manager: "custom",
        accountant: "full",
        viewer: "none",
        developer: "none",
        driver: "none",
        maintainer: "none",
      });
      expect(row?.roles.account_manager.note).toMatch(/only .* they created/i);
      expect(row?.roles.accountant.note).toMatch(/any quote or booking/i);
      expect(row?.roles.accountant.note).toMatch(/not of a deleted one/i);
      expect(row?.description).toMatch(/Lost asks for the reason|reason/i);
    });

    it("says in the Events row and the role description that an accountant changes the status", () => {
      expect(accountant("Events")?.note).toMatch(/its status/i);
      expect(ROLE_DESCRIPTIONS.accountant).toMatch(/change its status/i);
    });

    it("keeps the Booked Date row at none for an accountant, and says the date follows the status", () => {
      expect(accountant("Booked Date")?.level).toBe("none");
      expect(accountant("Booked Date")?.note).toMatch(/follows the status/i);
    });

    // docs/specs/signing-likelihood.md §3.3: everyone who opens the quote sees the number; Edit and
    // Delete's rule decides who changes it.
    it("has a Signing Likelihood row: full for an admin, custom for an account manager, read for a viewer and an accountant", () => {
      const row = PERMISSIONS.find((p) => p.label === "Signing Likelihood");
      expect(row?.category).toBe("Day to Day Operations");
      expect(Object.keys(row?.roles ?? {}).sort()).toEqual([...roles].sort());
      const levels = Object.fromEntries(
        Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
      );
      expect(levels).toEqual({
        admin: "full",
        account_manager: "custom",
        accountant: "read",
        viewer: "read",
        developer: "none",
        driver: "none",
        maintainer: "none",
      });
      expect(row?.roles.account_manager.note).toMatch(/only .* they created/i);
      expect(row?.description).toMatch(/0 to 100/);
    });

    // docs/specs/qbo-invoice-09-banner.md §5: the red notice on a quote whose QuickBooks invoice needs
    // attention. Only an accountant sees it; an admin who is not an accountant does not.
    it("has a QuickBooks Invoice Alerts row: full for an accountant, none for everyone else", () => {
      const row = PERMISSIONS.find((p) => p.label === "QuickBooks Invoice Alerts");
      expect(row?.category).toBe("Day to Day Operations");
      expect(Object.keys(row?.roles ?? {}).sort()).toEqual([...roles].sort());
      const levels = Object.fromEntries(
        Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
      );
      expect(levels).toEqual({
        admin: "none",
        account_manager: "none",
        accountant: "full",
        viewer: "none",
        developer: "none",
        driver: "none",
        maintainer: "none",
      });
      expect(row?.description).toMatch(/no longer matches the quote/i);
      expect(row?.roles.accountant.note).toMatch(/deleted quotes excepted/i);
    });

    // docs/specs/qbo-invoice-11-counts-and-marks.md §5: the counts and marks join the notice.
    it("says the alerts are also the red counts on the sidebar's Accountant item and the Need attention tab, and the red mark on a row", () => {
      const row = PERMISSIONS.find((p) => p.label === "QuickBooks Invoice Alerts");
      expect(row?.description).toBe(
        "The red notice on a quote whose QuickBooks invoice needs attention, the red count on the Accountant entry of the sidebar and on the Need attention tab of the Accountant page, and the red mark on the quote's row in the lists. A quote needs attention when its invoice in QuickBooks no longer matches the quote.",
      );
      expect(row?.roles.accountant.level).toBe("full");
      expect(row?.roles.accountant.note).toBe(
        "Sees the notice on any quote with a QuickBooks invoice, and in the counts and marks, deleted quotes excepted.",
      );
    });

    // docs/specs/qbo-invoice-10-need-attention-tab.md §5: the Need attention tab lists the same quotes,
    // and an administrator can open it though they do not see the alerts.
    it("tells an administrator that the Need attention tab lists the quotes the alerts are about", () => {
      const row = PERMISSIONS.find((p) => p.label === "QuickBooks Invoice Alerts");
      expect(row?.roles.admin.level).toBe("none");
      expect(row?.roles.admin.note).toBe(
        "Does not see the invoice alerts on the quote or in the counts and marks. The Need attention tab on the Accountant page lists the same quotes, and they can open it.",
      );
    });

    it("can neither create, edit, delete nor release a work tracker — and the matrix says so", () => {
      const note = accountant("Work Trackers")?.note ?? "";
      expect(accountant("Work Trackers")?.level).toBe("custom");
      expect(note).toMatch(/cannot create, edit, delete or release/i);
      expect(note).toMatch(/Release All/);
    });

    it("can mark a week ready for payment and create the QuickBooks bill", () => {
      const row = accountant("Driver Payments & QuickBooks Bills");
      expect(row?.level).toBe("custom");
      expect(row?.note).toMatch(/Ready for Payment/);
      expect(row?.note).toMatch(/QuickBooks bill/);
    });

    it("answers for every role on the new payments row", () => {
      const entry = PERMISSIONS.find((p) => p.label === "Driver Payments & QuickBooks Bills");
      expect(Object.keys(entry?.roles ?? {}).sort()).toEqual([...roles].sort());
    });

    // docs/specs/accountant-quotes-02-accountant-page.md: AR and AR Deposits moved to /accountant.
    describe("Accounts Receivable (the Accountant page)", () => {
      const row = PERMISSIONS.find((p) => p.label === "Accounts Receivable");

      it("sits in Day to Day Operations, right after Payment History", () => {
        const index = PERMISSIONS.findIndex((p) => p.label === "Accounts Receivable");
        expect(PERMISSIONS[index - 1]?.label).toBe("Payment History");
        expect(row?.category).toBe("Day to Day Operations");
      });

      it("is read-only for an admin and an accountant, and hidden from everyone else", () => {
        const levels = Object.fromEntries(
          Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
        );
        expect(levels).toEqual({
          admin: "read",
          accountant: "read",
          account_manager: "none",
          viewer: "none",
          developer: "none",
          driver: "none",
          maintainer: "none",
        });
      });

      it("tells an account manager and a viewer where they still see a balance", () => {
        expect(row?.roles.account_manager.note).toMatch(/Billing tab/);
        expect(row?.roles.viewer.note).toMatch(/Billing tab/);
      });

      // The AR tab was taken off the page when Collections replaced it.
      it("describes the AR Deposits tab and no longer an AR tab", () => {
        expect(row?.description).toMatch(/AR Deposits tab/);
        expect(row?.description).not.toMatch(/\bAR tab/);
        expect(ROLE_DESCRIPTIONS.accountant).toMatch(/its AR Deposits tab/);
        expect(ROLE_DESCRIPTIONS.accountant).not.toMatch(/AR and AR Deposits/);
      });

      // docs/specs/qbo-invoice-10-need-attention-tab.md §5.
      it("describes the Need attention tab, which lists the quotes whose invoice no longer matches", () => {
        expect(row?.description).toContain(
          "A second tab, Need attention, lists the quotes whose QuickBooks invoice no longer matches the quote; it opens on the newest event.",
        );
      });

      it("is no longer listed under Payment History, which only covers the Billing tab", () => {
        const payments = PERMISSIONS.find((p) => p.label === "Payment History");
        expect(payments?.description).not.toMatch(/AR Deposits/);
        expect(payments?.description).not.toMatch(/Quotes & Bookings/);
      });
    });

    // docs/specs/accountant-collections-09-design.md §4: the Collections tab and the invoice page.
    describe("Collections", () => {
      const row = PERMISSIONS.find((p) => p.label === "Collections");

      it("sits in Day to Day Operations, right after Accounts Receivable", () => {
        const index = PERMISSIONS.findIndex((p) => p.label === "Collections");
        expect(PERMISSIONS[index - 1]?.label).toBe("Accounts Receivable");
        expect(row?.category).toBe("Day to Day Operations");
      });

      it("is full for an admin and an accountant, and hidden from the other five roles", () => {
        const levels = Object.fromEntries(
          Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
        );
        expect(levels).toEqual({
          admin: "full",
          accountant: "full",
          account_manager: "none",
          viewer: "none",
          developer: "none",
          driver: "none",
          maintainer: "none",
        });
      });

      it("answers for all seven roles, with a note for each", () => {
        expect(Object.keys(row?.roles ?? {}).sort()).toEqual(Object.keys(ROLE_LABELS).sort());
        for (const [role, access] of Object.entries(row?.roles ?? {})) {
          expect(access.note, role).toBeTruthy();
        }
      });

      it("describes the tab, the invoice page and the tasks", () => {
        expect(row?.description).toMatch(/Collections tab of the Accountant page/);
        expect(row?.description).toMatch(/Show Not Due Yet/);
        expect(row?.description).toMatch(/invoice page/);
        expect(row?.description).toMatch(/closes by itself when the payment arrives/);
      });

      // docs/specs/accountant-collections-23-amount-type-switch.md §3.
      it("says the list has a Collections / Deposits / All switch, Show Not Due Yet and sorting", () => {
        expect(row?.description).toContain(
          "lists the bookings with an overdue payment, one open task each, with a Collections / Deposits / All switch, Show Not Due Yet and sorting.",
        );
        expect(row?.description).not.toContain("with Show Not Due Yet and sorting");
      });

      // docs/specs/accountant-collections-12-tabs-and-messages.md §3.
      it("says the invoice page has a Messages tab with the booking's internal chat", () => {
        expect(row?.description).toContain(
          "The page has a Messages tab with the booking's internal chat, the same as on the quote.",
        );
      });

      // docs/specs/accountant-collections-13-task-history-and-files.md §3.
      it("says Information shows the task history and the files, and who can change the files", () => {
        expect(row?.description).toContain(
          "Its Information tab shows the booking's task history and its files; the accountant can attach files and delete the ones attached by hand.",
        );
      });

      // docs/specs/accountant-collections-19-task-delete.md §3.
      it("says a closed task can be deleted from the task history and the open task cannot, right after the Information sentence", () => {
        expect(row?.description).toContain(
          "Its Information tab shows the booking's task history and its files; the accountant can attach files and delete the ones attached by hand. A closed task can be deleted from the task history; the open task cannot.",
        );
      });

      // docs/specs/accountant-collections-16-customer-page-view.md §3.
      it("says the invoice page can show the page the customer sees, and what signing and paying do there", () => {
        expect(row?.description).toContain(
          "A Customer view button shows the page the customer sees (Approved Quote, Signed Contract, Pay Invoice); signing there signs for the customer and Pay opens the online payment in a new tab.",
        );
      });

      const CUSTOMER_PAGE_SENTENCE =
        "Can open the customer's page on an invoice, with Show Customer View on a quote, or by its address, sign for the customer there, and start an online payment.";

      const OPEN_AP_SENTENCE =
        "Sees the Open AR button on a quote, which opens that booking's invoice page in a new tab.";

      // The Export to CSV button in the header of the Accountant page.
      const EXPORT_SENTENCE =
        "Export to CSV in the page header downloads the list as it is on screen — the Collections / Deposits / All switch and Show Not Due Yet applied, sorted as shown.";

      // The gold dollar badge of an overdue deposit on the Dashboard: admin and accountant only.
      const DASHBOARD_COIN_SENTENCE =
        "On the Dashboard they see the gold dollar badge on an event with an overdue deposit; hovering it shows the days overdue and clicking it opens the invoice page in a new tab.";

      const COIN_HIDDEN_SENTENCE =
        "The Dashboard does not show them the badge on an event with an overdue deposit.";

      it("tells the accountant what they can do there", () => {
        expect(accountant("Collections")?.note).toBe(
          `Can open Collections and every invoice page, write the next task, and record, edit and delete manual payments there. ${CUSTOMER_PAGE_SENTENCE} ${OPEN_AP_SENTENCE} ${EXPORT_SENTENCE} ${DASHBOARD_COIN_SENTENCE}`,
        );
      });

      it("tells an admin the same", () => {
        expect(row?.roles.admin.note).toBe(
          `Can open Collections and every invoice page, write the next task, and record, edit and delete manual payments there. ${CUSTOMER_PAGE_SENTENCE} ${OPEN_AP_SENTENCE} ${EXPORT_SENTENCE} ${DASHBOARD_COIN_SENTENCE}`,
        );
      });

      it("describes the badge: the same event as the Deposits list, for admin and accountant only", () => {
        expect(row?.description).toContain(
          "On the Dashboard, an event whose deposit is overdue wears a gold dollar badge",
        );
        expect(row?.description).toContain(
          "the same event that the Deposits list of Collections shows",
        );
        expect(row?.description).toContain("drawn for administrators and accountants only");
      });

      it("tells an account manager and a viewer that the Dashboard does not show them the badge", () => {
        expect(row?.roles.account_manager.note).toContain(COIN_HIDDEN_SENTENCE);
        expect(row?.roles.viewer.note).toContain(COIN_HIDDEN_SENTENCE);
      });

      // The Open AR button in the header of a quote (getQuotesBookingsCapabilities.openAp).
      it("says a quote has an Open AR button that opens the invoice page in a new tab", () => {
        expect(row?.description).toContain(
          "On a quote's page, an Open AR button in the header opens that booking's invoice page in a new tab.",
        );
      });

      it("tells an account manager and a viewer they do not get the Open AR button", () => {
        expect(row?.roles.account_manager.note).toContain("but not the Open AR button");
        expect(row?.roles.viewer.note).toContain("but not the Open AR button");
      });

      it("does not give the other five roles the customer's page through this row", () => {
        for (const role of [
          "account_manager",
          "viewer",
          "developer",
          "driver",
          "maintainer",
        ] as const) {
          expect(row?.roles[role].note, role).not.toContain("customer's page");
        }
      });

      it("is mentioned in the role description and in Accounts Receivable", () => {
        expect(ROLE_DESCRIPTIONS.accountant).toMatch(
          /Also has the Collections tab and the invoice page behind it, where they follow up overdue payments with tasks\./,
        );
        expect(PERMISSIONS.find((p) => p.label === "Accounts Receivable")?.description).toMatch(
          /The Accountant page opens on the Collections tab\./,
        );
      });
    });

    // docs/specs/accountant-audit-01-tab.md §3 and §5 (R4, R5): the Audit tab of the Accountant page.
    describe("Driver Audit", () => {
      const row = PERMISSIONS.find((p) => p.label === "Driver Audit");

      it("sits in Day to Day Operations, right after Collections", () => {
        const index = PERMISSIONS.findIndex((p) => p.label === "Driver Audit");
        expect(PERMISSIONS[index - 1]?.label).toBe("Collections");
        expect(row?.category).toBe("Day to Day Operations");
      });

      it("is read for an admin and an accountant, and none for the other five roles", () => {
        const levels = Object.fromEntries(
          Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
        );
        expect(levels).toEqual({
          admin: "read",
          accountant: "read",
          account_manager: "none",
          viewer: "none",
          developer: "none",
          driver: "none",
          maintainer: "none",
        });
      });

      it("answers for all seven roles, with a note for each", () => {
        expect(Object.keys(row?.roles ?? {}).sort()).toEqual(Object.keys(ROLE_LABELS).sort());
        for (const [role, access] of Object.entries(row?.roles ?? {})) {
          expect(access.note, role).toBeTruthy();
        }
      });

      it("describes the tab: the drivers table, the range, the trackers, the paid status, and that it is read-only", () => {
        expect(row?.description).toBe(
          "The Audit tab of the Accountant page. It lists every driver with their distance (in kilometres and miles), drive time, trips, Trips Subtotal and Paid (in the driver's own currency, USD or CAD, before tax) for a date range the user chooses (a preset such as This month, or any From and To dates); a week that the dates cut in half counts in full. Any column can be sorted, and a search bar finds a driver by name. Clicking a driver's row opens their weeks (Monday to Sunday) under it, each with its Bill #, Subtotal, Total with the driver's tax, and whether it has been paid; a week opens on the Work Trackers page in a new tab. Read-only: nothing on the tab changes a work tracker or a payment.",
        );
      });

      // The Export to CSV button in the header of the Accountant page.
      const EXPORT_SENTENCE =
        "Export to CSV in the page header downloads the drivers table for the range and search chosen.";

      it("tells an admin and an accountant what they can read, deactivated drivers included", () => {
        expect(row?.roles.admin.note).toBe(
          `Can open the Audit tab and read the totals and the work trackers of any driver, including drivers who are no longer active. ${EXPORT_SENTENCE}`,
        );
        expect(row?.roles.accountant.note).toBe(
          `Can open the Audit tab and read the totals and the work trackers of any driver, including drivers who are no longer active. Marking a week Paid stays on the Work Trackers pages. ${EXPORT_SENTENCE}`,
        );
      });

      it("says Export to CSV is for the same two roles, and for no one else", () => {
        for (const role of [
          "account_manager",
          "viewer",
          "developer",
          "driver",
          "maintainer",
        ] as const) {
          expect(row?.roles[role].note ?? "", role).not.toContain("Export to CSV");
        }
      });

      it("tells an account manager and a viewer where they still read work trackers", () => {
        expect(row?.roles.account_manager.note).toBe(
          "The Accountant page is for accountants and administrators. An account manager still reads their drivers' work trackers on the Work Trackers pages.",
        );
        expect(row?.roles.viewer.note).toBe(
          "The Accountant page is for accountants and administrators. A viewer still reads work trackers on the Work Trackers pages.",
        );
      });

      it("keeps the notes of the developer, driver and maintainer in the wording of the neighbouring rows", () => {
        const collections = PERMISSIONS.find((p) => p.label === "Collections");
        expect(row?.roles.developer.note).toBe(
          "Developer is only meant to work on the developer roadmap and the Dev Tools pages.",
        );
        expect(row?.roles.driver.note).toBe(collections?.roles.driver.note);
        expect(row?.roles.maintainer.note).toBe(collections?.roles.maintainer.note);
      });

      it("is named in the accountant's role description, before the line about what is hidden", () => {
        expect(ROLE_DESCRIPTIONS.accountant).toContain(
          "Also has the Audit tab of the Accountant page, where they see each driver's totals for a date range and open a driver to see each week's Subtotal, Total and Paid or Not paid.",
        );
        expect(
          ROLE_DESCRIPTIONS.accountant.endsWith(
            "Everything else on the web dashboard is hidden from this role.",
          ),
        ).toBe(true);
      });

      it("leaves the administrator's description as it was: full access", () => {
        expect(ROLE_DESCRIPTIONS.admin).toBe(
          "Full access to all features, settings, and team management.",
        );
      });
    });

    // docs/specs/accountant-kpi.md §5: the KPI tab of the Accountant page.
    describe("Collection KPIs", () => {
      const row = PERMISSIONS.find((p) => p.label === "Collection KPIs");

      it("sits in Day to Day Operations, right after Driver Audit", () => {
        const index = PERMISSIONS.findIndex((p) => p.label === "Collection KPIs");
        expect(PERMISSIONS[index - 1]?.label).toBe("Driver Audit");
        expect(row?.category).toBe("Day to Day Operations");
      });

      it("is read for an admin and an accountant, and none for the other five roles", () => {
        const levels = Object.fromEntries(
          Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
        );
        expect(levels).toEqual({
          admin: "read",
          accountant: "read",
          account_manager: "none",
          viewer: "none",
          developer: "none",
          driver: "none",
          maintainer: "none",
        });
      });

      it("answers for all seven roles, with a note for each", () => {
        expect(Object.keys(row?.roles ?? {}).sort()).toEqual(Object.keys(ROLE_LABELS).sort());
        for (const [role, access] of Object.entries(row?.roles ?? {})) {
          expect(access.note, role).toBeTruthy();
        }
      });

      it("describes the two numbers, the range, what counts, that a schedule change moves them, and that it is read-only", () => {
        expect(row?.description).toBe(
          "The KPI tab of the Accountant page. Two cards, Days to collect Deposit and Days to collect Final Payment: for a date range the user chooses (a preset such as This month, or any From and To dates), the average number of days between the day a payment of a booking's payment schedule was due and the day it was paid in full. Only payments paid in full count, in the range that holds the day they were paid in full; a payment paid before its due date is not counted. The numbers follow the payment schedules and payments as they are now, so editing a schedule changes them. Read-only.",
        );
      });

      it("tells an admin and an accountant what they can read, and that Export to CSV is off here", () => {
        const note =
          "Can open the KPI tab and read both numbers for any date range. Nothing on the tab changes a payment or a payment schedule. Export to CSV in the page header is disabled on this tab.";
        expect(row?.roles.admin.note).toBe(note);
        expect(row?.roles.accountant.note).toBe(note);
      });

      it("tells an account manager and a viewer where they still see a booking's payments", () => {
        expect(row?.roles.account_manager.note).toBe(
          "The Accountant page is for accountants and administrators. An account manager still sees a booking's payments on the Billing tab of the quote.",
        );
        expect(row?.roles.viewer.note).toBe(
          "The Accountant page is for accountants and administrators. A viewer still sees a booking's payments on the Billing tab of the quote.",
        );
      });

      it("keeps the notes of the developer, driver and maintainer in the wording of the neighbouring rows", () => {
        const audit = PERMISSIONS.find((p) => p.label === "Driver Audit");
        expect(row?.roles.developer.note).toBe(audit?.roles.developer.note);
        expect(row?.roles.driver.note).toBe(audit?.roles.driver.note);
        expect(row?.roles.maintainer.note).toBe(audit?.roles.maintainer.note);
      });

      it("is named in the accountant's role description, before the line about what is hidden", () => {
        expect(ROLE_DESCRIPTIONS.accountant).toContain(
          "Also has the KPI tab of the Accountant page, where they see the average number of days it takes to collect a booking's Deposit and Final Payment for a date range.",
        );
        expect(
          ROLE_DESCRIPTIONS.accountant.endsWith(
            "Everything else on the web dashboard is hidden from this role.",
          ),
        ).toBe(true);
      });
    });

    // docs/specs/accountant-roi-05-tab.md §6: the ROI tab of the Accountant page.
    describe("Bleacher ROI", () => {
      const row = PERMISSIONS.find((p) => p.label === "Bleacher ROI");

      it("sits in Day to Day Operations, right after Collection KPIs", () => {
        const index = PERMISSIONS.findIndex((p) => p.label === "Bleacher ROI");
        expect(PERMISSIONS[index - 1]?.label).toBe("Collection KPIs");
        expect(row?.category).toBe("Day to Day Operations");
        expect(PERMISSIONS.filter((p) => p.label === "Bleacher ROI")).toHaveLength(1);
      });

      it("is read for an admin and an accountant, and none for the other five roles", () => {
        const levels = Object.fromEntries(
          Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
        );
        expect(levels).toEqual({
          admin: "read",
          accountant: "read",
          account_manager: "none",
          viewer: "none",
          developer: "none",
          driver: "none",
          maintainer: "none",
        });
      });

      it("answers for all seven roles, with a note for each", () => {
        expect(Object.keys(row?.roles ?? {}).sort()).toEqual(Object.keys(ROLE_LABELS).sort());
        for (const [role, access] of Object.entries(row?.roles ?? {})) {
          expect(access.note, role).toBeTruthy();
        }
      });

      it("describes the table, the range, the money and the costs, what a click on a number opens, that it is in US dollars and that it is read-only", () => {
        expect(row?.description).toBe(
          "The ROI tab of the Accountant page. A table of every bleacher with its revenue, costs, profit, ROI and margin for a date range the user chooses (a preset such as This month, or any From and To dates), in US dollars or in Canadian dollars as the user chooses with a switch next to the dates, a CAD amount being converted at the fixed rate 1 USD = 1.37 CAD. Revenue is what each booked event is expected to bring, counted in full on the day the event starts, shared over its bleachers; costs are the bleacher's completed work trackers, except those of the type Repair / Maintenance (their pay is already inside the repair), its repairs and GPS. The table sorts by any column, both ways. A click on the Revenue or the Costs of a bleacher opens a list of what the number is made of for the range: the events, work trackers, repairs and GPS days. The numbers follow the events, work trackers and repairs as they are now. Read-only.",
        );
      });

      it("tells an admin and an accountant what they can read, what a click on a number lists, and what Export to CSV does here", () => {
        const note =
          "Can open the ROI tab of the Accountant page and read the revenue, costs, profit, ROI and margin of every bleacher for a date range. Nothing on the tab changes data. A USD / CAD switch next to the dates chooses the currency of every amount. A click on the Revenue or the Costs of a bleacher lists what the number is made of: the events, the work trackers with their drivers, the repairs with their vendors, and the GPS days. Export to CSV in the page header downloads the table.";
        expect(row?.roles.admin.note).toBe(note);
        expect(row?.roles.accountant.note).toBe(note);
      });

      it("tells an account manager and a viewer that the Accountant page is not theirs", () => {
        const note = "The Accountant page is for accountants and administrators.";
        expect(row?.roles.account_manager.note).toBe(note);
        expect(row?.roles.viewer.note).toBe(note);
      });

      it("keeps the notes of the developer, driver and maintainer in the wording of the neighbouring rows", () => {
        const kpi = PERMISSIONS.find((p) => p.label === "Collection KPIs");
        expect(row?.roles.developer.note).toBe(kpi?.roles.developer.note);
        expect(row?.roles.driver.note).toBe(kpi?.roles.driver.note);
        expect(row?.roles.maintainer.note).toBe(kpi?.roles.maintainer.note);
      });

      it("is named in the accountant's role description, after the KPI tab and before the line about what is hidden", () => {
        const roi =
          "Also has the ROI tab of the Accountant page, where they see the revenue, costs, profit, ROI and margin of every bleacher for a date range.";
        expect(ROLE_DESCRIPTIONS.accountant).toContain(roi);
        expect(ROLE_DESCRIPTIONS.accountant.indexOf(roi)).toBeGreaterThan(
          ROLE_DESCRIPTIONS.accountant.indexOf("Also has the KPI tab of the Accountant page"),
        );
        expect(
          ROLE_DESCRIPTIONS.accountant.endsWith(
            "Everything else on the web dashboard is hidden from this role.",
          ),
        ).toBe(true);
      });

      it("does not touch the administrator's description: full access", () => {
        expect(ROLE_DESCRIPTIONS.admin).toBe(
          "Full access to all features, settings, and team management.",
        );
      });
    });

    it("names the Accountant page and Quotes & Bookings in the role description and in every hidden-from-you note", () => {
      expect(ROLE_DESCRIPTIONS.accountant).toMatch(/Accountant page/);
      expect(ROLE_DESCRIPTIONS.accountant).toMatch(/Quotes & Bookings/);
      // Record a Payment (spec 10), Event Chat (spec 11) and Companies & Contacts
      // (accountant-address-book) are no longer hidden-from-you notes; Dashboard Cells still is.
      expect(accountant("Dashboard Cells")?.level).toBe("none");
      expect(accountant("Dashboard Cells")?.note).toMatch(/Accountant page/);
      expect(accountant("Dashboard Cells")?.note).toMatch(/Quotes & Bookings, read-only/);
      expect(accountant("Dashboard Cells")?.note).toMatch(/Companies & Contacts/);
      // docs/specs/accountant-team.md: the Team page is no longer hidden from the accountant.
      expect(accountant("Dashboard Cells")?.note).toMatch(/Team page/);
    });

    // docs/specs/accountant-team.md §6: the accountant sees every team member and edits a driver's
    // payment info and vendor — and the vendor companies. The matrix is what the account managers
    // read when they ask what an accountant may do, so it must say what the database allows.
    describe("Edit Team Members", () => {
      const row = PERMISSIONS.find((p) => p.label === "Edit Team Members");

      it("is custom for the accountant, and nothing else about the other roles changed", () => {
        const levels = Object.fromEntries(
          Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
        );
        expect(levels).toEqual({
          admin: "full",
          account_manager: "custom",
          accountant: "custom",
          viewer: "read",
          developer: "none",
          driver: "none",
          maintainer: "none",
        });
      });

      it("tells the accountant what they can change on a driver", () => {
        const note = accountant("Edit Team Members")?.note ?? "";
        expect(note).toMatch(/payment info/i);
        expect(note).toMatch(/currency, unit, tax, rates and tiers, deadhead, setup, teardown/);
        expect(note).toMatch(/vendor company/i);
        expect(note).toMatch(/driver type/i);
      });

      it("tells the accountant what they can only read, and what they cannot do", () => {
        const note = accountant("Edit Team Members")?.note ?? "";
        expect(note).toMatch(/zones, phone, home address, vehicle and documents/);
        expect(note).toMatch(/without changing them/i);
        expect(note).toMatch(/cannot change a driver's name, zones or roles/i);
        expect(note).toMatch(/cannot open anyone who is not a driver/i);
      });

      it("says the vendor companies can be created, edited and deleted, QuickBooks link included", () => {
        const note = accountant("Edit Team Members")?.note ?? "";
        expect(note).toMatch(/create, edit and delete vendor companies/i);
        expect(note).toMatch(/hidden, not removed/i);
        expect(note).toMatch(/QuickBooks connection and QuickBooks vendor/);
      });

      it("says that roles add up for someone who is also an account manager", () => {
        const note = accountant("Edit Team Members")?.note ?? "";
        expect(note).toMatch(/also an account manager/i);
        expect(note).toMatch(/own zones/);
      });

      it("is named in the role description", () => {
        expect(ROLE_DESCRIPTIONS.accountant).toMatch(/Team page/);
        expect(ROLE_DESCRIPTIONS.accountant).toMatch(/vendor/i);
      });

      it("still cannot invite or deactivate anyone, and the notes say the Team page is open", () => {
        for (const label of ["Invite Team Members", "Deactivate Team Members"]) {
          const entry = accountant(label);
          expect(entry?.level, label).toBe("none");
          expect(entry?.note, label).toMatch(/Can open the Team page but cannot/);
        }
      });
    });

    // docs/specs/accountant-address-book.md §4: an accountant creates, edits and soft-deletes
    // companies, contacts and venues, like an account manager. The matrix is what account managers
    // read when they ask what an accountant may do, so it must say what the database allows.
    describe("Companies & Contacts", () => {
      const row = PERMISSIONS.find((p) => p.label === "Companies & Contacts");

      it("is full for an admin, an account manager and an accountant; read for a viewer; none for the rest", () => {
        const levels = Object.fromEntries(
          Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
        );
        expect(levels).toEqual({
          admin: "full",
          account_manager: "full",
          accountant: "full",
          viewer: "read",
          developer: "none",
          driver: "none",
          maintainer: "none",
        });
      });

      it("tells the accountant what they can do, and where venues are added", () => {
        const note = accountant("Companies & Contacts")?.note ?? "";
        expect(note).toMatch(/create, edit and delete any company, contact or venue/i);
        expect(note).toMatch(/Quote Language/);
        expect(note).toMatch(/Default Venue/);
        expect(note).toMatch(/nothing is removed from the database/i);
      });

      it("is named in the role description", () => {
        expect(ROLE_DESCRIPTIONS.accountant).toMatch(/Companies & Contacts/);
      });
    });

    it("no longer describes itself as having no permissions", () => {
      expect(ROLE_DESCRIPTIONS.accountant).not.toMatch(/no permissions yet/i);
    });

    it("sits right after the account manager column", () => {
      expect(ROLE_ORDER.indexOf("accountant")).toBe(ROLE_ORDER.indexOf("account_manager") + 1);
    });

    it("tells account managers they cannot grant the role", () => {
      const invite = PERMISSIONS.find((p) => p.label === "Invite Team Members");
      expect(invite?.roles.account_manager.note).toMatch(/Accountant/);
    });
  });

  // Mark Paid / Mark Unpaid on a driver's week: an admin and an accountant record it, nobody else
  // does. The database refuses the change from anyone else, and this row is what tells them so.
  describe("Driver Week Paid / Unpaid", () => {
    const entry = PERMISSIONS.find((p) => p.label === "Driver Week Paid / Unpaid");

    it("answers for every role", () => {
      expect(Object.keys(entry?.roles ?? {}).sort()).toEqual([...roles].sort());
    });

    it("is full for an admin and an accountant, and nobody else", () => {
      const full = Object.entries(entry?.roles ?? {})
        .filter(([, access]) => access.level !== "none")
        .map(([role, access]) => [role, access.level]);
      expect(full.sort()).toEqual([
        ["accountant", "full"],
        ["admin", "full"],
      ]);
    });

    it("tells an account manager they cannot, even though they run the rest of the payment", () => {
      const note = entry?.roles.account_manager.note ?? "";
      expect(note).toMatch(/cannot mark a week Paid or Unpaid/i);
      expect(note).toMatch(/database refuses/i);
    });
  });

  // docs/specs/accountant-quotes-06-am-read-only-payments.md: an account manager (lead and junior
  // alike) no longer records a payment. Spec 06 left an admin only; docs/specs/accountant-quotes-10
  // gave the accountant the right, so this block was edited on purpose.
  describe("Record a Payment (spec 06, widened by spec 10)", () => {
    const row = PERMISSIONS.find((p) => p.label === "Record a Payment");
    const levels = Object.fromEntries(
      Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
    );

    it("is full for an admin and an accountant, and none for every other role", () => {
      expect(levels).toEqual({
        admin: "full",
        account_manager: "none",
        accountant: "full",
        viewer: "none",
        developer: "none",
        driver: "none",
        maintainer: "none",
      });
    });

    it("tells an account manager that reading the history is a separate thing they can still do", () => {
      const note = row?.roles.account_manager.note ?? "";
      expect(note).toMatch(/reading the payment history is a separate thing/i);
      expect(note).toMatch(/still do that/i);
    });

    it("no longer describes the lead / own-quotes rule or a disabled button", () => {
      const note = row?.roles.account_manager.note ?? "";
      expect(note).not.toMatch(/lead account manager/i);
      expect(note).not.toMatch(/disabled/i);
    });

    it("leaves the Payment History row readable for an account manager", () => {
      const history = PERMISSIONS.find((p) => p.label === "Payment History");
      expect(history?.roles.account_manager.level).toBe("read");
    });
  });

  // docs/specs/accountant-quotes-09-payments-edit-delete-ui.md §3: a manual payment can be edited and
  // deleted now. The matrix has to say so — it is the answer people get when they ask what they may do.
  describe("Record a Payment and Payment History (spec 09)", () => {
    const recordRow = PERMISSIONS.find((p) => p.label === "Record a Payment");
    const historyRow = PERMISSIONS.find((p) => p.label === "Payment History");

    it("no longer says a recorded payment can never be edited or deleted", () => {
      expect(recordRow?.description).not.toMatch(/can never be edited or deleted/i);
      expect(recordRow?.description).not.toMatch(/recording the same amount as a negative/i);
    });

    it("says a manual payment can be edited or deleted with a reason, and what that leaves behind", () => {
      const text = recordRow?.description ?? "";
      expect(text).toMatch(/can be edited/i);
      expect(text).toMatch(/amount, date, method, payer, reference, notes, installment/i);
      expect(text).toMatch(/deleted with a reason/i);
      expect(text).toMatch(/stays on the record/i);
      expect(text).toMatch(/no longer counts/i);
      expect(text).toMatch(/cannot be restored/i);
    });

    it("says Stripe payments cannot be edited or deleted, and that a negative amount is still the refund", () => {
      const text = recordRow?.description ?? "";
      expect(text).toMatch(/Stripe payments cannot be edited or deleted/i);
      expect(text).toMatch(/negative amount is still how a refund or a bounced check is recorded/i);
    });

    it("tells an admin they can edit and delete any manual payment on any quote or booking", () => {
      expect(recordRow?.roles.admin.note).toMatch(
        /edit and delete any manual payment on any quote or booking/i,
      );
    });

    it("leaves the levels of Record a Payment as spec 06 and 10 set them: admin and accountant full, everyone else none", () => {
      const levels = Object.fromEntries(
        Object.entries(recordRow?.roles ?? {}).map(([role, access]) => [role, access.level]),
      );
      expect(levels).toEqual({
        admin: "full",
        account_manager: "none",
        accountant: "full",
        viewer: "none",
        developer: "none",
        driver: "none",
        maintainer: "none",
      });
    });

    it("says on Payment History that a deleted payment is hidden unless Show deleted is on, and who sees the reason", () => {
      const text = historyRow?.description ?? "";
      expect(text).toMatch(/hidden unless Show deleted is on/i);
      expect(text).toMatch(/reason it was deleted is shown only to those who can record payments/i);
    });

    it("does not change who reads Payment History", () => {
      const levels = Object.fromEntries(
        Object.entries(historyRow?.roles ?? {}).map(([role, access]) => [role, access.level]),
      );
      expect(levels).toEqual({
        admin: "read",
        account_manager: "read",
        accountant: "read",
        viewer: "read",
        developer: "none",
        driver: "none",
        maintainer: "none",
      });
    });
  });

  // docs/specs/accountant-quotes-10-accountant-writes-payments.md §4: only an admin and an accountant
  // create, edit and delete payments, and the matrix is where people read it.
  describe("Record a Payment and Payment History (spec 10)", () => {
    const recordRow = PERMISSIONS.find((p) => p.label === "Record a Payment");
    const historyRow = PERMISSIONS.find((p) => p.label === "Payment History");
    const eventsRow = PERMISSIONS.find((p) => p.label === "Events");

    it("tells an accountant they can record, edit and delete any manual payment, like an administrator", () => {
      const row = recordRow?.roles.accountant;
      expect(row?.level).toBe("full");
      expect(row?.note).toMatch(
        /record, edit and delete any manual payment on any quote or booking/i,
      );
      expect(row?.note).toMatch(/same as an administrator/i);
    });

    it("says in the description that only an administrator or an accountant can do it", () => {
      expect(recordRow?.description).toMatch(
        /Only an administrator or an accountant can do this\./,
      );
    });

    it("keeps the accountant at read on Payment History, and points to Record a Payment for changing", () => {
      const row = historyRow?.roles.accountant;
      expect(row?.level).toBe("read");
      expect(row?.note).toMatch(/deleted payments and the reason they were deleted included/i);
      expect(row?.note).toMatch(/Changing payments is a separate thing — see Record a Payment/);
    });

    it("no longer says the QuickBooks flag is the one thing an accountant changes on a quote", () => {
      expect(ROLE_DESCRIPTIONS.accountant).not.toMatch(/the one thing they can change/i);
      expect(eventsRow?.roles.accountant.note).not.toMatch(/the one thing they can change/i);
      expect(ROLE_DESCRIPTIONS.accountant).toMatch(/QuickBooks Invoice Flag/);
      expect(ROLE_DESCRIPTIONS.accountant).toMatch(/can record, edit and delete manual payments/i);
      expect(eventsRow?.roles.accountant.note).toMatch(
        /What they can change is its status, the QuickBooks Invoice Flag, the payments, the payment schedule/,
      );
    });

    it("leaves every other role's Record a Payment answer where it was", () => {
      expect(recordRow?.roles.admin.level).toBe("full");
      for (const role of [
        "account_manager",
        "viewer",
        "developer",
        "driver",
        "maintainer",
      ] as const) {
        expect(recordRow?.roles[role].level, role).toBe("none");
      }
    });
  });

  // docs/specs/accountant-quotes-11-accountant-internal-chat.md §4: an accountant uses the internal
  // chat — joins, reads, posts where they joined, edits their own messages, mentions and is mentioned,
  // leaves — and adds and removes no one. The matrix is where people read it.
  describe("Event Chat (spec 11)", () => {
    const row = PERMISSIONS.find((p) => p.label === "Event Chat");
    const levels = Object.fromEntries(
      Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
    );

    // docs/specs/conversations-01-internal-chat.md D1 and §10: every web role chats the way an account
    // manager does, the developer in ticket chats; the driver has no chat page yet.
    it("is custom for every role that uses the chat, full for an admin, none for the driver", () => {
      expect(levels).toEqual({
        admin: "full",
        account_manager: "custom",
        accountant: "custom",
        viewer: "custom",
        developer: "custom",
        driver: "none",
        maintainer: "custom",
      });
    });

    it("tells the viewer, the maintainer and the accountant the same as an account manager", () => {
      for (const role of ["viewer", "maintainer", "accountant"] as const) {
        expect(row?.roles[role].note, role).toBe(row?.roles.account_manager.note);
      }
    });

    it("tells the developer the same, and that they see the ticket chats", () => {
      expect(row?.roles.developer.note).toContain(row?.roles.account_manager.note ?? "-");
      expect(row?.roles.developer.note).toMatch(/ticket chats/i);
    });

    it("tells them they read, post, join, leave and manage members, and edit only their own messages", () => {
      const note = row?.roles.accountant.note ?? "";
      expect(note).toMatch(/read every conversation, post, join any of them and leave/i);
      expect(note).toMatch(/add someone to a chat they are in and remove someone from it/i);
      expect(note).toMatch(/edit or delete their own messages/i);
    });

    it("is no longer the 'hidden from you' note", () => {
      expect(row?.roles.accountant.note).not.toMatch(
        /Everything else on the web dashboard is hidden/i,
      );
    });

    it("names the internal chat in the accountant's role description", () => {
      expect(ROLE_DESCRIPTIONS.accountant).toMatch(/internal chat/i);
    });
  });

  // docs/specs/maintainer-dashboard-cells.md: a maintainer writes notes in dashboard cells,
  // and only edits the ones they wrote.
  describe("maintainer on the dashboard", () => {
    const row = (label: string) => PERMISSIONS.find((p) => p.label === label)?.roles.maintainer;

    it("has a custom Dashboard Cells answer that names the own-notes-only rule", () => {
      const cells = row("Dashboard Cells");
      expect(cells?.level).toBe("custom");
      expect(cells?.note).toMatch(/wrote themselves/i);
    });

    it("no longer says the dashboard is hidden from them", () => {
      expect(ROLE_DESCRIPTIONS.maintainer).not.toMatch(/nothing else on the dashboard/i);
      expect(row("Dashboard Cells")?.note).not.toMatch(/hidden/i);
    });

    it("only reads Events; Work Trackers is a custom answer since the Repair / Maintenance work tracker", () => {
      expect(row("Events")?.level).toBe("read");
      expect(row("Work Trackers")?.level).toBe("custom");
    });
  });

  // docs/specs/qbo-invoice-03a-province-tax-codes.md §4: the QuickBooks page also holds the tax
  // code of each Canadian province. Only an administrator maintains it; no role gains anything.
  describe("Quickbooks Connections (province tax codes)", () => {
    const connections = PERMISSIONS.find((p) => p.label === "Quickbooks Connections");

    // docs/specs/qbo-invoice-03e-canadian-settings-cad-only.md §3: only a CAD connection has them.
    it("tells an administrator they also set the tax code of every Canadian province, for each Canadian (CAD) connection", () => {
      expect(connections?.roles.admin.level).toBe("full");
      expect(connections?.roles.admin.note).toContain(
        "also sets, for each Canadian (CAD) connection, the QuickBooks tax code to use for every Canadian province",
      );
    });

    // docs/specs/qbo-invoice-03c-no-tax-code.md §4: and the code a Canadian invoice line carries
    // when it has no tax.
    it("tells an administrator they also set the 'no tax' code of a Canadian invoice", () => {
      expect(connections?.roles.admin.note).toContain(
        "the QuickBooks tax code that means 'no tax' on a Canadian invoice",
      );
    });

    it("still keeps the page from every other role", () => {
      for (const role of ROLE_ORDER.filter((r) => r !== "admin")) {
        expect(connections?.roles[role].level, role).toBe("none");
      }
    });
  });

  // docs/specs/qbo-invoice-12a-quote-types-page.md §4: the Quote Types page assigns each quote type
  // its QuickBooks Product/Service. An admin and an accountant open it; nobody else does.
  describe("Quote Types (spec qbo-invoice-12a)", () => {
    const row = PERMISSIONS.find((p) => p.label === "Quote Types");

    it("is a Configuration row that answers for every role, right after Work Tracker Types", () => {
      expect(row?.category).toBe("Configuration");
      expect(Object.keys(row?.roles ?? {}).sort()).toEqual([...roles].sort());
      const labels = PERMISSIONS.map((p) => p.label);
      expect(labels.indexOf("Quote Types")).toBe(labels.indexOf("Work Tracker Types") + 1);
    });

    // docs/specs/qbo-invoice-12c-manage-quote-types.md §4: an administrator also adds, renames and
    // deletes the types, so the accountant, who only assigns Products/Services, is `custom`.
    it("is full for an admin, custom for an accountant, and none for every other role", () => {
      const levels = Object.fromEntries(
        Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
      );
      expect(levels).toEqual({
        admin: "full",
        account_manager: "none",
        accountant: "custom",
        viewer: "none",
        developer: "none",
        driver: "none",
        maintainer: "none",
      });
    });

    it("describes the page: a Product/Service per quote type and QuickBooks connection, and that an administrator also adds, renames and deletes the types", () => {
      expect(row?.description).toBe(
        "This applies to the Quote Types page under Configuration, where each quote type (City, Corporate, Rural …) is assigned the QuickBooks Product/Service its invoice line is sold as, per QuickBooks connection. An administrator also adds, renames and deletes the types; a type that quotes or prices use cannot be deleted.",
      );
    });

    it("tells an admin they can manage the types and assign, and an accountant they can only assign", () => {
      expect(row?.roles.admin.note).toBe(
        "Can add, rename and delete quote types (not one that quotes or prices use), and assign, change or clear the Product/Service of any quote type, per QuickBooks connection.",
      );
      expect(row?.roles.accountant.note).toBe(
        "Can assign, change or clear the Product/Service of any quote type, per QuickBooks connection. Cannot add, rename or delete a quote type.",
      );
    });

    it("tells every other role the page is hidden, in the wording of the neighbouring rows", () => {
      const neighbour = PERMISSIONS.find((p) => p.label === "Work Tracker Types");
      for (const role of [
        "account_manager",
        "developer",
        "viewer",
        "driver",
        "maintainer",
      ] as const) {
        expect(row?.roles[role].level, role).toBe("none");
        expect(row?.roles[role].note, role).toBeTruthy();
      }
      expect(row?.roles.maintainer.note).toBe(neighbour?.roles.maintainer.note);
      expect(row?.roles.viewer.note).toBe(neighbour?.roles.viewer.note);
      expect(row?.roles.driver.note).toBe(neighbour?.roles.driver.note);
    });

    it("names the page in the accountant's role description, and in the note that says what else is hidden", () => {
      expect(ROLE_DESCRIPTIONS.accountant).toContain(
        "Also has the Quote Types page under Configuration, where they choose the QuickBooks Product/Service of each quote type.",
      );
      expect(
        ROLE_DESCRIPTIONS.accountant.endsWith(
          "Everything else on the web dashboard is hidden from this role.",
        ),
      ).toBe(true);
      const hidden = PERMISSIONS.find((p) => p.label === "Quickbooks Connections");
      expect(hidden?.roles.accountant.note).toMatch(/Quote Types page under Configuration/);
    });
  });

  // docs/specs/qbo-invoice-07-card-buttons.md §5: the Create invoice and Update invoice buttons on
  // the Billing tab are the first place a person can use the feature, so the matrix says who may.
  describe("QuickBooks Invoice (create and update) (spec qbo-invoice-07)", () => {
    const row = PERMISSIONS.find((p) => p.label === "QuickBooks Invoice (create and update)");
    const flagRow = PERMISSIONS.find((p) => p.label === "QuickBooks Invoice Flag");
    const eventsRow = PERMISSIONS.find((p) => p.label === "Events");

    it("is a Day to Day Operations row that answers for every role", () => {
      expect(row?.category).toBe("Day to Day Operations");
      expect(Object.keys(row?.roles ?? {}).sort()).toEqual([...roles].sort());
    });

    it("is full for an admin and an accountant, and none for every other role", () => {
      const levels = Object.fromEntries(
        Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
      );
      expect(levels).toEqual({
        admin: "full",
        account_manager: "none",
        accountant: "full",
        viewer: "none",
        developer: "none",
        driver: "none",
        maintainer: "none",
      });
    });

    it("describes the buttons, and says the invoice is never sent to the client", () => {
      expect(row?.description).toMatch(
        /^The Create invoice and Update invoice buttons on the Billing tab of a quote or booking\. Create makes the invoice in QuickBooks from the quote, for a booked quote that has none; Update replaces the invoice's content with the quote's current data\. The invoice is saved in QuickBooks for the books and is never sent to the client\./,
      );
    });

    // docs/specs/qbo-invoice-08-view-and-check.md §5: the description gains the two extra buttons and
    // the check time; the levels do not change (the test of the levels above still holds).
    it("spec 08: also describes View in QuickBooks, Check again and the check time", () => {
      expect(row?.description).toMatch(
        / A quote that has an invoice also gets View in QuickBooks, which opens the invoice, and Check again, which re-compares the QuickBooks invoice with the quote; the card also shows when the quote was last checked\./,
      );
    });

    // docs/specs/qbo-invoice-12b-use-the-mapping.md §4: where the line's Product/Service comes from.
    it("spec 12b: says the line's Product/Service is the one assigned on the Quote Types page, and that a type with none cannot be invoiced", () => {
      expect(row?.description).toMatch(
        / The line's Product\/Service is the one assigned to the quote's type on the Quote Types page; a quote whose type has none cannot be invoiced\.$/,
      );
    });

    it("tells an admin and an accountant what they can do, and that Update asks first", () => {
      expect(row?.roles.admin.note).toBe(
        "Can create the invoice of any booked quote and update any invoice.",
      );
      expect(row?.roles.accountant.note).toBe(
        "Can create the invoice of any booked quote, on a quote of any office, and update any invoice. Update always asks first.",
      );
    });

    it("tells an account manager they cannot, and that they can still tick the flag", () => {
      expect(row?.roles.account_manager.note).toBe(
        "Cannot create or update a QuickBooks invoice. They can still tick the QuickBooks Invoice Flag.",
      );
      expect(row?.roles.viewer.note).toBe("Cannot create or update a QuickBooks invoice.");
      expect(row?.roles.driver.note).toBe("Drivers only have access to the Driver Mobile App.");
    });

    it("keeps the developer note about quotes and the maintainer note of the other rows", () => {
      expect(row?.roles.developer.note).toBe(flagRow?.roles.developer.note);
      expect(row?.roles.maintainer.note).toBe(flagRow?.roles.maintainer.note);
    });

    it("no longer says the QuickBooks Invoice Flag pushes nothing to QuickBooks, and points to the new row", () => {
      expect(flagRow?.description).not.toMatch(/does not push anything to QuickBooks/);
      expect(flagRow?.description).toMatch(
        /It is also ticked automatically when an invoice is created from the quote \(see QuickBooks Invoice \(create and update\)\)\.$/,
      );
    });

    it("keeps the levels of the QuickBooks Invoice Flag row where they were", () => {
      const levels = Object.fromEntries(
        Object.entries(flagRow?.roles ?? {}).map(([role, access]) => [role, access.level]),
      );
      expect(levels).toEqual({
        admin: "full",
        account_manager: "full",
        accountant: "full",
        viewer: "read",
        developer: "none",
        driver: "none",
        maintainer: "none",
      });
    });

    it("names the invoice in the accountant's role description and in their note on Events", () => {
      expect(ROLE_DESCRIPTIONS.accountant).toMatch(
        /and create or update a quote's QuickBooks invoice/,
      );
      expect(eventsRow?.roles.accountant.note).toMatch(
        /and the QuickBooks invoice \(see those rows\)/,
      );
    });
  });
});

// The page tells people what they may do and the code decides it; this keeps the two from drifting.
describe("Send Emails", () => {
  const row = PERMISSIONS.find((p) => p.label === "Send Emails");

  it("is granted to exactly the roles canSendEmail allows: admin, account manager and accountant", () => {
    for (const role of Object.keys(ROLE_LABELS) as WebRole[]) {
      expect(row?.roles[role].level !== "none", role).toBe(canSendEmail([role]));
    }
    expect(
      (Object.keys(ROLE_LABELS) as WebRole[]).filter((role) => row?.roles[role].level === "full"),
    ).toEqual(expect.arrayContaining(["admin", "account_manager", "accountant"]));
  });

  it("tells a viewer why the buttons are dimmed", () => {
    expect(row?.roles.viewer.note).toMatch(/dimmed/i);
  });
});

// docs/specs/repairs-04-table.md §5: the Repairs page shows vendors, invoices and costs to the four
// roles that open it, and for now it only lists repairs (editing is on the Dashboard).
describe("Repairs page rows", () => {
  const maintenance = PERMISSIONS.find((p) => p.label === "Repairs & Maintenance");
  const costs = PERMISSIONS.find((p) => p.label === "Repair Costs & Vendors");
  // docs/specs/repairs-09a-repair-writes.md §5 (D146) and docs/specs/repairs-09b1-services.md §5
  // (D166): what the last sentences of the row say, since the repair window writes and the services
  // carry the amounts.
  const WRITES_SENTENCE =
    "An administrator and a maintainer can add a repair and, in the repair window, change its vendor, invoice number, status, currency, repair days and notes; the status can also be changed from the pill in a row. Moving a repair into Completed records the moment it was completed and asks which of the open damage reports linked to the repair to close; the closed ones leave the drivers' phones, and the ones not chosen stay open and are unlinked from the repair; moving it out of Completed clears that moment and leaves the reports closed. The amounts are edited through the services: an administrator and a maintainer add, change and delete a service, with its bleacher, category, severity, description and its four amounts, and the total of the repair follows a moment later, when the server has added the services up. The total cannot be typed in. An administrator and a maintainer also add files to a repair and delete them, in the repair window.";

  // docs/specs/repairs-09b2-bleachers-zone-reports.md §5 (D188): the sentence added at the end of the
  // description of the costs row.
  // docs/specs/repairs-11-dashboard.md §5 (D214): the same window opens from a bar on the Dashboard.
  const DASHBOARD_WINDOW_SENTENCE =
    "The same window opens from the bar of a repair on the Dashboard.";

  const LINKS_SENTENCE =
    "A service also decides the repair's bleachers and zone, which the table shows, and when a service puts a bleacher on a Completed repair, the person is asked which of the bleacher's open damage reports, reported before the repair ended, to close.";

  it("has the Repair Costs & Vendors row right after Repairs & Maintenance", () => {
    expect(costs).toBeDefined();
    expect(PERMISSIONS.indexOf(costs!)).toBe(PERMISSIONS.indexOf(maintenance!) + 1);
    expect(costs?.category).toBe("Day to Day Operations");
  });

  it("is custom for the administrator and the maintainer, read for the other two that open the page, none for the rest", () => {
    for (const role of ["admin", "maintainer"] as WebRole[]) {
      expect(costs?.roles[role].level, role).toBe("custom");
    }
    for (const role of ["account_manager", "viewer"] as WebRole[]) {
      expect(costs?.roles[role].level, role).toBe("read");
    }
    for (const role of ["developer", "driver", "accountant"] as WebRole[]) {
      expect(costs?.roles[role].level, role).toBe("none");
    }
  });

  it("says every role that opens the page sees all of it, and what an administrator and a maintainer can change", () => {
    expect(costs?.description).toMatch(/Every role that opens the Repairs page sees all of it/);
    expect(costs?.description).toContain(WRITES_SENTENCE);
    expect(costs?.description).not.toMatch(/The page only reads for now/);
    expect(costs?.description).not.toMatch(/The status is the one thing the page changes/);
    expect(costs?.roles.account_manager.note).toMatch(/not only the ones they created/);
  });

  // docs/specs/repairs-05-toolbar.md §5 (D61): the Vendor filter lists every vendor.
  it("says the Vendor filter lists every vendor, and tells the viewer so", () => {
    expect(costs?.description).toMatch(
      /Every role that opens the Repairs page sees all of it\. The Vendor filter lists every vendor, not only the ones that have repairs\. /,
    );
    expect(costs?.roles.viewer.note).toMatch(
      /^Sees every column and the total cost strip, vendors included, and the name of every vendor in the Vendor filter\./,
    );
    expect(costs?.roles.viewer.level).toBe("read");
  });

  // docs/specs/repairs-06-expanded-row.md §5: the expanded row, the service window and the damage
  // report window show data every one of the four roles already reads, so only the description
  // grows; the notes of the roles do not change.
  it("describes the open repair, the service window and the damage report, before the last sentence", () => {
    expect(costs?.description).toMatch(
      /A repair opens in place to show its services, one row for each bleacher and category with its amounts\. /,
    );
    expect(costs?.description).toMatch(
      /A service opens in a window with the bleacher's number, model number, type and zone, and with the damage reports it came from: who reported the damage, the damage levels, the note, the photos and whether it was resolved\. /,
    );
    expect(costs?.description).toMatch(
      /have repairs\. A repair opens in place[\s\S]*delete them, in the repair window\. A service also decides[\s\S]*ended, to close\.$/,
    );
  });

  // docs/specs/repairs-07-repair-window.md §5: the repair window shows data the four roles already
  // read; only the files are not for every role, because the database does not give them to a viewer.
  it("describes the repair window, with its files, right before the last sentence", () => {
    expect(costs?.description).toContain(
      `whether it was resolved. A button at the end of each row opens the repair in a window of its own, with the vendor and its address, the invoice number, the status, the repair days, the zone, the bleachers, the notes, the day the damage was reported, its services with their totals and, for an administrator, an account manager and a maintainer, its files. ${DASHBOARD_WINDOW_SENTENCE} ${WRITES_SENTENCE}`,
    );
    expect(costs?.description?.endsWith(`${WRITES_SENTENCE} ${LINKS_SENTENCE}`)).toBe(true);
  });

  it("tells every role that opens the page about the repair window, and the viewer about the files", () => {
    expect(costs?.roles.admin.note).toMatch(
      /^Sees every column and the total cost strip, and opens the repair window with its files\./,
    );
    expect(costs?.roles.account_manager.note).toMatch(
      /^Sees every column and the total cost strip, for every repair and not only the ones they created, and opens the repair window with its files\./,
    );
    expect(costs?.roles.viewer.note).toMatch(
      /^Sees every column and the total cost strip, vendors included, and the name of every vendor in the Vendor filter\. Opens the repair window but does not see its files\./,
    );
    expect(costs?.roles.maintainer.note).toMatch(
      /^Sees every column and the total cost strip, vendors included, and opens the repair window with its files\./,
    );
  });

  // docs/specs/repairs-08-status.md §5 (D110, D121): the administrator and the maintainer change the
  // status; the account manager and the viewer see a label. The levels stay as they were.
  it("tells the administrator and the maintainer that they change the status and edit the repair", () => {
    expect(costs?.roles.admin.note).toBe(
      "Sees every column and the total cost strip, and opens the repair window with its files. Changes the status from the pill, adds repairs, and edits their vendor, invoice number, currency, days and notes in the window; edits the amounts through the services, while the total is calculated and cannot be typed in. Adds files to a repair and deletes them in the repair window.",
    );
    expect(costs?.roles.maintainer.note).toBe(
      "Sees every column and the total cost strip, vendors included, and opens the repair window with its files. Changes the status from the pill, adds repairs, and edits their vendor, invoice number, currency, days and notes in the window; edits the amounts through the services, while the total is calculated and cannot be typed in. Adds files to a repair and deletes them in the repair window.",
    );
  });

  it("tells the account manager and the viewer that the status is a label", () => {
    expect(costs?.roles.account_manager.note).toBe(
      "Sees every column and the total cost strip, for every repair and not only the ones they created, and opens the repair window with its files. The status is a label; it cannot be changed here. The files can be opened, not added or deleted.",
    );
    expect(costs?.roles.viewer.note).toBe(
      "Sees every column and the total cost strip, vendors included, and the name of every vendor in the Vendor filter. Opens the repair window but does not see its files. The status is a label; it cannot be changed here.",
    );
  });

  it("changes only the level of the administrator and the maintainer (D166)", () => {
    expect(costs?.roles.admin.level).toBe("custom");
    expect(costs?.roles.maintainer.level).toBe("custom");
    expect(costs?.roles.account_manager.level).toBe("read");
    expect(costs?.roles.viewer.level).toBe("read");
  });

  it("leaves the notes of the roles that do not open the page as they were", () => {
    expect(costs?.roles.developer.note).toMatch(/Developers do not have access to repairs/);
    expect(costs?.roles.driver.note).toBe("Drivers only have access to the Driver Mobile App.");
  });

  // docs/specs/repairs-09a-repair-writes.md §5 (D124, D146): the old row says what an administrator
  // and a maintainer do on the Repairs page, and what is still left to the Dashboard.
  it("tells the old row that the Repairs page adds, edits, deletes and restores repairs", () => {
    expect(maintenance?.description).toContain(
      "On the Repairs page an administrator or a maintainer adds a repair, edits its vendor, invoice number, status, currency, repair days and notes in its window, changes its status from the pill in a row, deletes it, and shows and restores deleted ones. They also add, edit and delete the services of a repair, from its open row, from its window and from the service window; a deleted service cannot be brought back. A service also keeps the repair's list of bleachers and its zone: the first service on a bleacher adds the bleacher to the repair, removing the last one takes it off, the zone is set from the first bleacher that has one, and a bleacher in another zone is refused. The first service on a bleacher also links the bleacher's open damage reports to the repair; on a Completed repair the person is asked which of the ones reported before the repair ended to close, and the ones not chosen stay open and unlinked. They also add files to a repair and delete them, in its window. On the Dashboard the same window opens from the bar of a repair, from \"+ Create\" and from the maintenance icon of a cell: an administrator and a maintainer add and change repairs there, and everyone else who opens the Dashboard only reads them.",
    );
    expect(maintenance?.description).not.toMatch(/until the repair window can edit/);
    expect(maintenance?.description).not.toMatch(/only lists repairs/);
  });

  it("tells the administrator, the account manager, the viewer and the maintainer what they do on the page", () => {
    expect(maintenance?.roles.admin.note).toMatch(
      /Changes the status of any repair from the Repairs page\. On the Repairs page adds, edits, deletes and restores repairs, and adds, edits and deletes their services, which also set the repair's bleachers, zone and damage report links, and adds and deletes their files\. The window of a repair has a Work Tracker button that opens a new Repair \/ Maintenance work tracker\. The window of a service has the same button, with that service's bleacher already chosen\.$/,
    );
    expect(maintenance?.roles.account_manager.note).toBe(
      "Can view every repair and its services, on the Repairs page and on the Dashboard, whoever created it, but cannot add, edit, delete or restore one, change its status, its services or its files.",
    );
    expect(maintenance?.roles.account_manager.note).not.toMatch(/status menu/);
    expect(maintenance?.roles.viewer.note).toMatch(/Sees the status but cannot change it\.$/);
    expect(maintenance?.roles.maintainer.note).toBe(
      "Can create, edit, delete, and restore any repair, including its services, bleachers and files, regardless of who created it. Uses the Repairs page to look repairs up, add them, edit their details, status and services (which also set the repair's bleachers, zone and damage report links), delete and restore them, and add and delete their files. Also adds a repair from the Dashboard, with \"+ Create\" and with the maintenance icon of a cell. The window of a repair has a Work Tracker button that opens a new Repair / Maintenance work tracker. The window of a service has the same button, with that service's bleacher already chosen.",
    );
  });

  // docs/specs/repairs-09b2-bleachers-zone-reports.md §5 (D188): the sentences say what a service does
  // to the repair around it; no level changes in either row.
  it("tells the matrix that a service keeps the repair's bleachers and zone and links damage reports (D188)", () => {
    expect(maintenance?.description).toContain(
      "A service also keeps the repair's list of bleachers and its zone",
    );
    expect(maintenance?.description).toContain(
      "on a Completed repair the person is asked which of the ones reported before the repair ended to close",
    );
    expect(maintenance?.description).not.toMatch(
      /does not change the repair's list of bleachers yet/,
    );
    expect(costs?.description).toContain(LINKS_SENTENCE);
    expect(maintenance?.roles.admin.note).toContain(
      "which also set the repair's bleachers, zone and damage report links",
    );
    expect(maintenance?.roles.maintainer.note).toContain(
      "(which also set the repair's bleachers, zone and damage report links)",
    );
    expect(maintenance?.roles.admin.note).not.toMatch(/not yet their bleachers/);
  });

  it("leaves the note of the viewer, and the notes of the costs row, as they were (D188)", () => {
    expect(maintenance?.roles.viewer.note).toMatch(/Sees the status but cannot change it\.$/);
    expect(costs?.roles.admin.note).toMatch(
      /while the total is calculated and cannot be typed in\. Adds files to a repair and deletes them in the repair window\.$/,
    );
  });

  // docs/specs/repairs-09b3-files.md §5 (D205): the files are added and deleted by the same two
  // roles; the sentences say so and the levels do not change.
  it("tells the matrix that an administrator and a maintainer add and delete files, and that nobody else does (D205)", () => {
    expect(maintenance?.description).toContain(
      "They also add files to a repair and delete them, in its window.",
    );
    expect(maintenance?.description).not.toContain(
      "The Dashboard form still edits a repair's bleachers and its files on its own.",
    );
    expect(maintenance?.description).not.toMatch(/files are still edited from the Dashboard/);
    expect(maintenance?.roles.admin.note).toContain("and adds and deletes their files.");
    expect(maintenance?.roles.maintainer.note).toContain("add and delete their files");
    expect(maintenance?.roles.account_manager.note).toMatch(/or its files\.$/);
    expect(maintenance?.roles.admin.note).not.toMatch(/not yet their files/);
    expect(maintenance?.roles.maintainer.note).not.toMatch(/the Dashboard for their files/);

    expect(costs?.description).toContain(
      "An administrator and a maintainer also add files to a repair and delete them, in the repair window.",
    );
    expect(costs?.description).not.toMatch(/the files cannot be edited yet/);
    expect(costs?.roles.admin.note).toMatch(
      /Adds files to a repair and deletes them in the repair window\.$/,
    );
    expect(costs?.roles.maintainer.note).toMatch(
      /Adds files to a repair and deletes them in the repair window\.$/,
    );
    expect(costs?.roles.account_manager.note).toMatch(
      /The files can be opened, not added or deleted\.$/,
    );
    expect(costs?.roles.viewer.note).not.toMatch(/add files|Adds files/);
  });

  it("leaves the level of every role of the old row as it was, except the account manager's (D219)", () => {
    expect(maintenance?.roles.admin.level).toBe("full");
    expect(maintenance?.roles.account_manager.level).toBe("read");
    expect(maintenance?.roles.viewer.level).toBe("read");
    expect(maintenance?.roles.maintainer.level).toBe("full");
  });
});

// docs/specs/repairs-11-dashboard.md §5 (D214 to D220, D235): the maintenance flow of the Dashboard
// moves to the repair window, an account manager only reads, a maintainer creates from "+ Create"
// and from a cell, nobody reassigns an owner, and a manager opens a repair from a damage report.
describe("the Dashboard uses the repair window (spec 11)", () => {
  const find = (label: string) => PERMISSIONS.find((p) => p.label === label);
  const maintenance = find("Repairs & Maintenance");
  const cells = find("Dashboard Cells");
  const reports = find("Damage Reports");

  it("says a maintainer adds a repair from the Dashboard and an account manager only reads (D215, D219)", () => {
    expect(maintenance?.roles.account_manager.level).toBe("read");
    expect(maintenance?.roles.account_manager.note).toMatch(/on the Dashboard/);
    expect(maintenance?.roles.account_manager.note).not.toMatch(
      /only edit or delete ones they created/,
    );
    expect(maintenance?.roles.maintainer.note).toMatch(
      /Also adds a repair from the Dashboard, with "\+ Create" and with the maintenance icon of a cell\. The window of a repair has a Work Tracker button that opens a new Repair \/ Maintenance work tracker\. The window of a service has the same button, with that service's bleacher already chosen\.$/,
    );
    expect(maintenance?.roles.maintainer.note).not.toMatch(
      /the Dashboard form can still change them/,
    );
  });

  it("no longer says an administrator reassigns maintenance events between account managers (D220)", () => {
    expect(maintenance?.roles.admin.note).not.toMatch(/reassign/i);
    expect(maintenance?.roles.admin.level).toBe("full");
  });

  it("takes maintenance events off the account manager's cell note and gives the maintainer the icon (D218)", () => {
    expect(cells?.roles.account_manager.note).toContain(
      "and work trackers and sub-rentals from a cell, but can edit or delete only those cells",
    );
    expect(cells?.roles.account_manager.note).not.toMatch(/maintenance events/);
    expect(cells?.roles.maintainer.note).toContain(
      "They can create a repair from a cell with the maintenance icon, and a Repair / Maintenance work tracker with the truck icon, but not events or sub-rentals.",
    );
    expect(cells?.roles.maintainer.note).toMatch(/wrote themselves/);
    expect(cells?.roles.maintainer.level).toBe("custom");
    expect(cells?.roles.account_manager.level).toBe("custom");
  });

  it("tells the matrix who creates a repair from a damage report (D217, D235)", () => {
    const sentence =
      "Can create a repair from an open report; when the repair is Completed the person is asked whether to close the report.";
    expect(reports?.roles.admin.note).toMatch(/regardless of who created it\. Can create a repair/);
    expect(reports?.roles.admin.note).toContain(sentence);
    expect(reports?.roles.maintainer.note).toContain(sentence);
    expect(
      reports?.roles.account_manager.note?.endsWith("Cannot create a repair from a report."),
    ).toBe(true);
    expect(reports?.roles.viewer.note).not.toMatch(/repair/);
  });

  it("tells the matrix that an administrator and a maintainer close a report without a repair", () => {
    const sentence =
      "Can also close an open report with Mark as Resolved, without creating a repair.";
    expect(reports?.roles.admin.note?.endsWith(sentence)).toBe(true);
    expect(reports?.roles.maintainer.note?.endsWith(sentence)).toBe(true);
    expect(reports?.roles.account_manager.note).not.toMatch(/Mark as Resolved/);
    expect(reports?.roles.viewer.note).not.toMatch(/Mark as Resolved/);
  });

  it("leaves the levels of the damage reports row as they were", () => {
    expect(reports?.roles.admin.level).toBe("full");
    expect(reports?.roles.account_manager.level).toBe("custom");
    expect(reports?.roles.viewer.level).toBe("read");
    expect(reports?.roles.maintainer.level).toBe("full");
  });
});

// docs/specs/dashboard-analytics-02-access-shell.md §2.5 and §5 (D31): the row of the Dashboard &
// Analytics page, in the group Scorecards, read for the three roles that open it. Spec 05 §5
// rewrites its description and the notes of the three roles now that the page shows figures.
describe("the Dashboard & Analytics row (dashboard-analytics specs 02 and 05)", () => {
  const row = PERMISSIONS.find((p) => p.label === "Dashboard & Analytics");

  it("exists, once, in the group Scorecards, right after Driver Scorecard", () => {
    expect(PERMISSIONS.filter((p) => p.label === "Dashboard & Analytics")).toHaveLength(1);
    expect(row?.category).toBe("Scorecards");
    const index = PERMISSIONS.findIndex((p) => p.label === "Dashboard & Analytics");
    expect(PERMISSIONS[index - 1]?.label).toBe("Driver Scorecard");
  });

  it("describes the page, in US dollars, as read-only", () => {
    expect(row?.description).toBe(
      "The Dashboard & Analytics page, in the Quality Assurance menu. It adds up what the fleet's repairs cost, in US dollars (a repair paid in Canadian dollars is converted at the exchange rate of the day it starts), for a year or for all time: the total spend, the share of bleachers with no open major damage report, the average spend per bleacher, the bleachers that have an open damage report and how much of the yearly budget is used; the cost by operating zone, by bleacher model and by damage category, with a chart; the six vendors with the most labor and parts spend; and the labor, parts, tax and freight of the completed repairs. Everything on the page is read only.",
    );
  });

  it("names every block of the page and says it is read only", () => {
    const description = row?.description ?? "";
    for (const part of [
      "in US dollars",
      "converted at the exchange rate",
      "total spend",
      "the share of bleachers with no open major damage report",
      "average spend per bleacher",
      "bleachers that have an open damage report",
      "yearly budget",
      "operating zone",
      "bleacher model",
      "damage category",
      "with a chart",
      "six vendors",
      "labor and parts",
      "labor, parts, tax and freight of the completed repairs",
      "read only",
    ]) {
      expect(description, part).toContain(part);
    }
  });

  it("is read for an administrator, a viewer and a maintainer, with the same note", () => {
    expect(row?.roles.admin.level).toBe("read");
    expect(row?.roles.viewer.level).toBe("read");
    expect(row?.roles.maintainer.level).toBe("read");
    const note =
      "Opens the page and reads every figure on it, vendors and budget included. Nothing on it can be changed.";
    expect(row?.roles.admin.note).toBe(note);
    expect(row?.roles.viewer.note).toBe(note);
    expect(row?.roles.maintainer.note).toBe(note);
  });

  it("is none for an account manager, a developer, a driver and an accountant", () => {
    for (const role of ["account_manager", "developer", "driver", "accountant"] as const) {
      expect(row?.roles[role].level, role).toBe("none");
    }
    expect(row?.roles.account_manager.note).toBe(
      "Account managers do not have this page; it is hidden from them. They still read every repair on the Repairs page.",
    );
    expect(row?.roles.developer.note).toBe(
      "Developers do not have access to repairs or maintenance data. This role is limited to the product roadmap.",
    );
    expect(row?.roles.driver.note).toBe("Drivers only have access to the Driver Mobile App.");
    expect(row?.roles.accountant.note).toContain("Everything else on the web dashboard is hidden");
  });

  it("is in the maintainer's role description, before the line about quotes", () => {
    expect(ROLE_DESCRIPTIONS.maintainer).toContain(
      "Reads the Dashboard & Analytics page of maintenance figures. No quotes, payments, or team management.",
    );
  });
});

// docs/specs/vendors-page.md §5 (D4, D5, D6): the Vendors page is open to every role but a developer;
// admin, account manager, maintainer and accountant add, edit, delete and restore; a viewer reads.
describe("Vendors", () => {
  const row = PERMISSIONS.find((p) => p.label === "Vendors");

  it("is a row that answers for every role", () => {
    expect(row).toBeDefined();
    expect(Object.keys(row!.roles).sort()).toEqual(Object.keys(ROLE_LABELS).sort());
  });

  it("is full for the four roles that manage vendors", () => {
    for (const role of ["admin", "account_manager", "maintainer", "accountant"] as const) {
      expect(row?.roles[role].level, role).toBe("full");
    }
  });

  it("is read for a viewer, who opens a window that cannot be changed", () => {
    expect(row?.roles.viewer.level).toBe("read");
    expect(row?.roles.viewer.note).toMatch(/cannot be changed/i);
  });

  it("is hidden from a developer and a driver", () => {
    expect(row?.roles.developer.level).toBe("none");
    expect(row?.roles.driver.level).toBe("none");
  });

  it("names the vendor type in words an account manager can read", () => {
    expect(row?.description).toMatch(/Driver for the companies that employ our drivers/);
    expect(row?.description).toMatch(/Repairs for repair and parts companies/);
  });

  // docs/specs/vendors-page.md §11 (D25): the repair windows' Vendor select can create a vendor, for
  // the two roles that edit a repair.
  it("tells an administrator and a maintainer they can create a vendor from the repair windows", () => {
    for (const role of ["admin", "maintainer"] as const) {
      expect(row?.roles[role].note, role).toMatch(
        /Vendor select of the Edit repair and New repair windows/,
      );
      expect(row?.roles[role].note, role).toMatch(/\+ Create vendor/);
    }
  });

  it("is named in the descriptions of the maintainer and the accountant, so 'everything else is hidden' stays true", () => {
    expect(ROLE_DESCRIPTIONS.maintainer).toContain("Vendors page");
    expect(ROLE_DESCRIPTIONS.accountant).toContain("Vendors page");
    const costs = PERMISSIONS.find((p) => p.label === "Dashboard & Analytics");
    expect(costs?.roles.maintainer.level).toBe("read");
  });

  it("is said in the accountant's note on Edit Team Members, which still manages vendors from a driver", () => {
    const team = PERMISSIONS.find((p) => p.label === "Edit Team Members");
    expect(team?.roles.accountant.note).toContain(
      "the same vendors are managed on the Vendors page",
    );
  });
});

// The Parts Inventory page: opened by an administrator and a maintainer, nobody else. Both may do
// everything on it (docs/specs/parts-inventory-page.md §7): add, change and delete a part, and
// create and rename a category from the Category field.
describe("Parts Inventory", () => {
  const row = PERMISSIONS.find((p) => p.label === "Parts Inventory");

  it("is a Day to Day Operations row that answers for every role, right after Vendors", () => {
    expect(row).toBeDefined();
    expect(row?.category).toBe("Day to Day Operations");
    expect(Object.keys(row?.roles ?? {}).sort()).toEqual(Object.keys(ROLE_LABELS).sort());
    const labels = PERMISSIONS.map((p) => p.label);
    expect(labels.indexOf("Parts Inventory")).toBe(labels.indexOf("Vendors") + 1);
  });

  it("is full for an admin and a maintainer, and none for every other role", () => {
    const levels = Object.fromEntries(
      Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
    );
    expect(levels).toEqual({
      admin: "full",
      account_manager: "none",
      accountant: "none",
      viewer: "none",
      developer: "none",
      driver: "none",
      maintainer: "full",
    });
  });

  it("says in its description where the page sits, who opens it and what it does", () => {
    expect(row?.description).toMatch(/Parts Inventory page/);
    expect(row?.description).toMatch(/right after Vendors/);
    expect(row?.description).toMatch(/administrators and maintainers/);
    expect(row?.description).toMatch(
      /driver, zone, category, description, quantity, notes, unit cost/,
    );
    expect(row?.description).toMatch(/total cost/);
    expect(row?.description).toMatch(/search/);
    expect(row?.description).toMatch(/row of totals/);
    expect(row?.description).toMatch(/apart for each currency/);
    expect(row?.description).toMatch(/Category field/);
    expect(row?.description).toMatch(/cannot be deleted or switched off from the app/);
  });

  it("no longer says the page is empty", () => {
    expect(row?.description).not.toMatch(/empty for now/);
    for (const role of ["admin", "maintainer"] as const) {
      expect(row?.roles[role].note, role).not.toMatch(/empty for now/);
    }
    expect(ROLE_DESCRIPTIONS.maintainer).not.toMatch(/empty for now/);
  });

  it("tells an admin and a maintainer what they can do: add, change and delete a part, create and rename a category", () => {
    const note =
      "Opens the page, adds a part, changes any field of it and deletes it (the row is hidden and only a developer can bring it back). Creates a category from the Category field and renames any category. A category cannot be deleted or switched off from the app.";
    expect(row?.roles.admin.note).toBe(note);
    expect(row?.roles.maintainer.note).toBe(note);
  });

  it("tells the other roles that the page is hidden from them", () => {
    for (const role of ["account_manager", "viewer", "accountant", "developer"] as const) {
      expect(row?.roles[role].note, role).toMatch(/Parts Inventory page/);
    }
  });

  it("is named in the maintainer's role description and in the note that lists what a maintainer has", () => {
    expect(ROLE_DESCRIPTIONS.maintainer).toContain(
      "Also has the Parts Inventory page, where they list, add, change and delete the spare parts drivers hold and create and rename part categories.",
    );
    const zoneManager = PERMISSIONS.find((p) => p.label === "Zone Manager");
    expect(zoneManager?.roles.maintainer.note).toContain("Parts Inventory page");
  });

  it("does not appear in the role description of any role that cannot open it", () => {
    for (const role of [
      "account_manager",
      "viewer",
      "accountant",
      "developer",
      "driver",
    ] as const) {
      expect(ROLE_DESCRIPTIONS[role], role).not.toContain("Parts Inventory");
    }
  });
});

// docs/specs/accountant-roi-01-access.md §2.3 (D21 of docs/specs/accountant-roi-plan.md): the
// database lets an accountant read every repair and its services, because the ROI tab of the
// Accountant page works out the cost of each bleacher from them. There is still no Repairs page and
// no write. The text is pinned exactly, since the accountants read it on /permissions.
describe("Repairs & Maintenance for an accountant (accountant ROI spec 01)", () => {
  const row = PERMISSIONS.find((p) => p.label === "Repairs & Maintenance");

  it("is custom, not none", () => {
    expect(row?.roles.accountant.level).toBe("custom");
  });

  it("says what the role reads and what it does not, in exactly these words", () => {
    expect(row?.roles.accountant.note).toBe(
      "Has no Repairs page and cannot add, edit, delete or restore a repair, its services or its files. The database lets this role read every repair and its services, and the ROI tab of the Accountant page uses them to work out the cost of each bleacher.",
    );
  });

  it("does not move any other role of the row", () => {
    const levels = Object.fromEntries(
      (Object.keys(ROLE_LABELS) as WebRole[]).map((role) => [role, row?.roles[role].level]),
    );
    expect(levels).toEqual({
      admin: "full",
      account_manager: "read",
      developer: "none",
      viewer: "read",
      driver: "none",
      maintainer: "full",
      accountant: "custom",
    });
  });
});

// docs/specs/payment-schedule-admin-accountant-edit.md §3.6: who changes the payment schedule and the
// date of its first installment.
describe("Payment Schedule", () => {
  const row = PERMISSIONS.find((p) => p.label === "Payment Schedule");
  const eventsRow = PERMISSIONS.find((p) => p.label === "Events");

  it("exists, once", () => {
    expect(PERMISSIONS.filter((p) => p.label === "Payment Schedule")).toHaveLength(1);
  });

  it("is full for an admin and an accountant", () => {
    expect(row?.roles.admin.level).toBe("full");
    expect(row?.roles.accountant.level).toBe("full");
  });

  it("is custom for an account manager: the edit page, never the first date", () => {
    expect(row?.roles.account_manager.level).toBe("custom");
    expect(row?.roles.account_manager.note).toMatch(/Cannot set the date of the first installment/);
    expect(row?.roles.account_manager.note).toMatch(/database refuses it/);
  });

  it("is read for a viewer and none for the other roles", () => {
    expect(row?.roles.viewer.level).toBe("read");
    for (const role of ["developer", "driver", "maintainer"] as const) {
      expect(row?.roles[role].level, role).toBe("none");
    }
  });

  it("says in both of the roles that can that the first installment itself is never removed", () => {
    expect(row?.roles.admin.note).toMatch(/first installment itself cannot be removed/);
    expect(row?.roles.accountant.note).toMatch(/first installment itself cannot be removed/);
  });

  it("the Events row no longer says nobody can change the first date, and names the two roles", () => {
    for (const role of ["admin", "account_manager"] as const) {
      const note = eventsRow?.roles[role].note ?? "";
      expect(note, role).not.toMatch(/nobody can set or change that date/i);
      expect(note, role).toMatch(
        /Only an admin or an accountant can set or change that date by hand/,
      );
      expect(note, role).toMatch(/that installment can never be deleted/);
    }
  });

  it("the accountant's role description says it changes the payment schedule", () => {
    expect(ROLE_DESCRIPTIONS.accountant).toMatch(/change its payment schedule/);
  });
});

// The Maintenance Settings page under Configuration: opened by an administrator and a maintainer,
// nobody else. It is empty for now; the matrix row says who may open it so that the options added
// to it later start from the right audience.
describe("Maintenance Settings", () => {
  const row = PERMISSIONS.find((p) => p.label === "Maintenance Settings");

  it("is a Configuration row that answers for every role, right after Zone Manager", () => {
    expect(row).toBeDefined();
    expect(row?.category).toBe("Configuration");
    expect(Object.keys(row?.roles ?? {}).sort()).toEqual(Object.keys(ROLE_LABELS).sort());
    const labels = PERMISSIONS.map((p) => p.label);
    expect(labels.indexOf("Maintenance Settings")).toBe(labels.indexOf("Zone Manager") + 1);
  });

  it("is full for an admin and a maintainer, and none for every other role", () => {
    const levels = Object.fromEntries(
      Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
    );
    expect(levels).toEqual({
      admin: "full",
      account_manager: "none",
      accountant: "none",
      viewer: "none",
      developer: "none",
      driver: "none",
      maintainer: "full",
    });
  });

  it("tells an admin and a maintainer that they open the page and every tab on it", () => {
    for (const role of ["admin", "maintainer"] as const) {
      expect(row?.roles[role].note, role).toMatch(/every tab on it/i);
    }
  });

  it("is in the maintainer's role description, with its Damage Categories tab, and in the note that lists what a maintainer has", () => {
    expect(ROLE_DESCRIPTIONS.maintainer).toContain("Maintenance Settings");
    expect(ROLE_DESCRIPTIONS.maintainer).toContain("Damage Categories tab");
    expect(ROLE_DESCRIPTIONS.maintainer).toContain("Budget tab");
    const zoneManager = PERMISSIONS.find((p) => p.label === "Zone Manager");
    expect(zoneManager?.roles.maintainer.note).toContain("Maintenance Settings");
  });
});

// The Damage Categories tab of the Maintenance Settings page: an administrator and a maintainer add,
// rename, deactivate and reactivate categories; nobody else opens the page. The database already
// lets only those two roles write the table, and has no delete policy.
describe("Damage Categories", () => {
  const row = PERMISSIONS.find((p) => p.label === "Damage Categories");

  it("is a Configuration row that answers for every role, right after Maintenance Settings", () => {
    expect(row).toBeDefined();
    expect(row?.category).toBe("Configuration");
    expect(Object.keys(row?.roles ?? {}).sort()).toEqual(Object.keys(ROLE_LABELS).sort());
    const labels = PERMISSIONS.map((p) => p.label);
    expect(labels.indexOf("Damage Categories")).toBe(labels.indexOf("Maintenance Settings") + 1);
  });

  // The name of a category that a damage report or a repair line refers to is locked, so the two
  // roles that manage categories are `custom`, not `full`.
  it("is custom for an admin and a maintainer, and none for every other role", () => {
    const levels = Object.fromEntries(
      Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
    );
    expect(levels).toEqual({
      admin: "custom",
      account_manager: "none",
      accountant: "none",
      viewer: "none",
      developer: "none",
      driver: "none",
      maintainer: "custom",
    });
  });

  it("tells both roles that a name is locked once a damage report or a repair refers to it, by the page and by the database", () => {
    for (const role of ["admin", "maintainer"] as const) {
      const note = row?.roles[role].note ?? "";
      expect(note, role).toMatch(/only while no damage report and no repair line refers to it/);
      expect(note, role).toMatch(/its name is locked/);
      expect(note, role).toMatch(/the database refuses the rename too/);
      expect(note, role).not.toMatch(/database does not check/);
    }
    expect(row?.description).toMatch(/name of a category that .* refers to cannot be changed/);
    expect(row?.description).toMatch(/the database refuses the rename of a used category as well/);
    expect(row?.description).not.toMatch(/database does not check/);
    expect(ROLE_DESCRIPTIONS.maintainer).toMatch(
      /a name is locked once a damage report or repair uses it/,
    );
  });

  it("says a category is never deleted, only deactivated and reactivated", () => {
    expect(row?.description).toMatch(/never deleted/);
    expect(row?.description).toMatch(/Deactivate/);
    expect(row?.description).toMatch(/Reactivate/);
  });

  it("tells an account manager and a viewer where they still see the categories", () => {
    expect(row?.roles.account_manager.note).toMatch(/Repairs page/);
    expect(row?.roles.viewer.note).toMatch(/Repairs page/);
  });
});

// The Budget tab of the Maintenance Settings page: an administrator and a maintainer add and edit the
// yearly maintenance budget; nobody deletes one. The database already lets only those two roles write
// MaintenanceBudgets (and has no delete policy); the Dashboard & Analytics page reads the budgets.
describe("Maintenance Budget", () => {
  const row = PERMISSIONS.find((p) => p.label === "Maintenance Budget");

  it("is a Configuration row that answers for every role, right after Damage Categories", () => {
    expect(row).toBeDefined();
    expect(row?.category).toBe("Configuration");
    expect(Object.keys(row?.roles ?? {}).sort()).toEqual(Object.keys(ROLE_LABELS).sort());
    const labels = PERMISSIONS.map((p) => p.label);
    expect(labels.indexOf("Maintenance Budget")).toBe(labels.indexOf("Damage Categories") + 1);
  });

  it("is custom for an admin and a maintainer (no delete), and none for every other role", () => {
    const levels = Object.fromEntries(
      Object.entries(row?.roles ?? {}).map(([role, access]) => [role, access.level]),
    );
    expect(levels).toEqual({
      admin: "custom",
      account_manager: "none",
      accountant: "none",
      viewer: "none",
      developer: "none",
      driver: "none",
      maintainer: "custom",
    });
  });

  it("says what a budget is, the one-per-year-and-currency rule, that it is edited at any time and never deleted", () => {
    const description = row?.description ?? "";
    expect(description).toMatch(/one budget per year and currency/);
    expect(description).toMatch(/edited at any time/);
    expect(description).toMatch(/cannot be deleted/);
  });

  it("says how Dashboard & Analytics joins two budgets of a year, at 1.37", () => {
    const description = row?.description ?? "";
    expect(description).toMatch(/1 USD = 1\.37 CAD/);
    expect(description).toMatch(/only one/);
  });

  it("tells an admin and a maintainer they add and edit, and that nobody deletes", () => {
    for (const role of ["admin", "maintainer"] as const) {
      const note = row?.roles[role].note ?? "";
      expect(note, role).toMatch(/Adds a budget/);
      expect(note, role).toMatch(/edits any budget at any time/);
      expect(note, role).toMatch(/Cannot delete a budget/);
    }
  });

  it("tells a viewer where they still read the budget", () => {
    expect(row?.roles.viewer.note).toMatch(/Dashboard & Analytics/);
  });
});

// docs/specs/bleacher-models-and-asset-value.md §8: the Assets page gets a model, chosen from a
// list of models, and an asset value; no role gains or loses a level.
describe("permission matrix: the Bleachers row (models and asset value)", () => {
  const bleachers = PERMISSIONS.find((p) => p.label === "Bleachers");

  it("says in the description that a bleacher has a model and an asset value that everyone who opens the page sees", () => {
    expect(bleachers?.description).toContain(
      "A bleacher has a model, chosen from a list of models, and an asset value in US dollars; everyone who opens the page sees both.",
    );
  });

  it("tells admin and maintainer that they set the model (from the list or a new one) and the value, and that a model cannot be renamed or removed", () => {
    for (const role of ["admin", "maintainer"] as const) {
      expect(bleachers?.roles[role].note, role).toContain(
        "Also sets a bleacher's model, choosing it from the list or adding a new model to the list, and its asset value. A model cannot be renamed or removed from the app.",
      );
    }
  });

  it("tells account manager and viewer that they can see both but change nothing", () => {
    for (const role of ["account_manager", "viewer"] as const) {
      expect(bleachers?.roles[role].note, role).toContain(
        "They can see a bleacher's model and asset value but cannot change them or add a model.",
      );
    }
  });

  it("keeps every level as it was", () => {
    expect(bleachers?.roles.admin.level).toBe("full");
    expect(bleachers?.roles.maintainer.level).toBe("full");
    expect(bleachers?.roles.account_manager.level).toBe("read");
    expect(bleachers?.roles.viewer.level).toBe("read");
    expect(bleachers?.roles.developer.level).toBe("none");
    expect(bleachers?.roles.driver.level).toBe("none");
    expect(bleachers?.roles.accountant.level).toBe("none");
  });
});

// docs/specs/repair-work-tracker.md §4.8: what the matrix says about the Repair / Maintenance work tracker.
describe("Repair / Maintenance work trackers", () => {
  const entry = (label: string) => PERMISSIONS.find((p) => p.label === label);

  it("gives a maintainer a custom Work Trackers answer that names the type, the rights, the amount and the rates", () => {
    const row = entry("Work Trackers")?.roles.maintainer;
    expect(row?.level).toBe("custom");
    expect(row?.note).toContain("Repair / Maintenance");
    expect(row?.note).toContain("change, delete, release and cancel any of them, whoever made it");
    expect(row?.note).toContain(
      "Types the amount in the Line Items tab and sees the driver's rates there",
    );
    expect(row?.note).toContain("Can choose any driver");
    expect(row?.note).toContain("read-only");
    expect(row?.note).toContain("no Work Trackers page");
    expect(row?.note).toContain("no contact (POC) field");
  });

  it("does not change what the other roles may do with work trackers", () => {
    const roles = entry("Work Trackers")?.roles;
    expect(roles?.admin.level).toBe("full");
    expect(roles?.account_manager.level).toBe("custom");
    expect(roles?.viewer.level).toBe("read");
    expect(roles?.accountant.level).toBe("custom");
    expect(roles?.developer.level).toBe("none");
  });

  it("tells that a maintainer opens a Repair / Maintenance work tracker from a Dashboard cell, but not events or sub-rentals", () => {
    const note = entry("Dashboard Cells")?.roles.maintainer.note ?? "";
    expect(note).toContain("a Repair / Maintenance work tracker with the truck icon");
    expect(note).toContain("but not events or sub-rentals");
    expect(note).not.toContain("work trackers or sub-rentals");
  });

  it("tells that the window of a repair has a Work Tracker button, for an administrator and a maintainer", () => {
    const sentence =
      "The window of a repair has a Work Tracker button that opens a new Repair / Maintenance work tracker.";
    const roles = entry("Repairs & Maintenance")?.roles;
    expect(roles?.admin.note).toContain(sentence);
    expect(roles?.maintainer.note).toContain(sentence);
    expect(roles?.account_manager.note).not.toContain("Work Tracker button");
  });

  // docs/specs/repair-work-tracker.md 4.6 (D22)
  it("tells that the window of a service has the same button, with its bleacher already chosen", () => {
    const sentence =
      "The window of a service has the same button, with that service's bleacher already chosen.";
    const roles = entry("Repairs & Maintenance")?.roles;
    expect(roles?.admin.note).toContain(sentence);
    expect(roles?.maintainer.note).toContain(sentence);
    expect(roles?.account_manager.note).not.toContain("same button");
    expect(entry("Work Trackers")?.roles.maintainer.note).toContain("from a service's window");
  });

  it("tells that the ROI does not count the type, because its pay is already inside the repair", () => {
    const description = entry("Bleacher ROI")?.description ?? "";
    expect(description).toContain(
      "except those of the type Repair / Maintenance (their pay is already inside the repair)",
    );
    expect(description).not.toContain(
      "costs are the bleacher's completed work trackers, its repairs",
    );
  });

  it("describes the maintainer as one who creates and manages Repair / Maintenance work trackers", () => {
    expect(ROLE_DESCRIPTIONS.maintainer).toContain(
      "Reads the events the Dashboard shows, and creates and manages Repair / Maintenance work trackers",
    );
    expect(ROLE_DESCRIPTIONS.maintainer).not.toContain(
      "work trackers the Dashboard shows but cannot change them",
    );
  });

  it("keeps the Team page closed to a maintainer, and says where they do see a driver's rates", () => {
    const row = entry("Edit Team Members")?.roles.maintainer;
    expect(row?.level).toBe("none");
    expect(row?.note).toContain("inside a Repair / Maintenance work tracker");
  });
});
