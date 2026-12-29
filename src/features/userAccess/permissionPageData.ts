import type { WebRole } from "./logic/determineAccess";

export type PermissionLevel = "full" | "read" | "custom" | "none";

export type PermissionAccess = {
  level: PermissionLevel;
  note?: string;
};

export type PermissionEntry = {
  label: string;
  description?: string;
  category: string;
  roles: Record<WebRole, PermissionAccess>;
};

export const ROLE_LABELS: Record<WebRole, string> = {
  admin: "Administrator",
  account_manager: "Account Manager",
  driver: "Driver",
  maintainer: "Maintainer",
  accountant: "Accountant",
  viewer: "Viewer",
  developer: "Developer",
};

export const ROLE_DESCRIPTIONS: Record<WebRole, string> = {
  admin: "Full access to all features, settings, and team management.",
  account_manager:
    "Manages their own assigned bleachers, drivers, and events. Cannot delete or modify company-wide data, other managers' records, or anything outside their own scope. A low-risk role to add without worrying about unintended changes to shared data.",
  developer:
    "Access to the product roadmap, the chat on its tickets (also under Messages → Internal), and the internal Dev Tools pages (Sync Health, Performance, Stripe Checkout, Damage Photos, QBO Sales Tax, Allowed Emails, Python Health, Allô Sample, Allô Backfill, Email Bodies Backfill, Contact Emails Backfill, Email Drafts Cleanup). The backfills save calls, texts, contacts' emails and email bodies into the database without showing them; the drafts cleanup deletes saved emails that Gmail says are still drafts, after a check that only lists them. Developers still cannot read contacts' emails. Developers alone can also open a hidden address, with no button or link in the app, that shows a quote's QuickBooks invoice exactly as QuickBooks sends it; it changes nothing, and administrators without the developer role are refused.",
  viewer:
    "Read-only access to operational data. Cannot create, edit, or delete anything, with two exceptions: on the Backlog page (Request a Feature in the header menu) they can submit and edit tickets, though not delete them, and in the internal chat (Messages → Internal, and a quote's Communication tab) they read, post, join and leave, as an account manager does.",
  driver:
    "Access to the mobile driver app only. Cannot access the web dashboard at all, and has no permissions related to the web dashboard features.",
  maintainer:
    "Looks after the condition of the fleet. Owns the Annual Inspections queue, and has full access to Damage Reports and Repairs. Can add and edit bleachers and the driver-app documents on the Assets page, and write notes in Dashboard cells, editing only the ones they wrote themselves. Reads the events the Dashboard shows, and creates and manages Repair / Maintenance work trackers. Also has the Vendors page, where they add and edit vendors. Also has the Parts Inventory page, where they list, add, change and delete the spare parts drivers hold and create and rename part categories. Also has the Maintenance Settings page under Configuration, which they share with administrators: its Damage Categories tab, where they add, rename, deactivate and reactivate damage categories (a name is locked once a damage report or repair uses it), and its Budget tab, where they add and edit the yearly maintenance budget. Also has the internal chat (Messages → Internal): they read, post, join and leave, as an account manager does. Reads the Dashboard & Analytics page of maintenance figures. No quotes, payments, or team management.",
  accountant:
    "For the people who handle finances. Sees every week and every driver on the Work Trackers pages, with each work tracker open for reading only, marks a driver's week Ready for Payment, creates its QuickBooks bill, and records it as Paid or Unpaid. Also has the Accountant page, which lists what each booking still owes on its AR Deposits tab, and Quotes & Bookings, read-only: the list and any quote or booking, plus its Files. On a quote or booking they can change its status and the QuickBooks Invoice Flag, and they can record, edit and delete manual payments, change its payment schedule and the date of its first installment, and create or update a quote's QuickBooks invoice. Also has the internal chat: they read, post, join and leave, and add or remove people in a chat they are in. Also has Companies & Contacts, where they create, edit and delete companies, contacts and venues. Also has the Team page: they see every team member, edit a driver's payment info and vendor, and manage the vendor companies. Cannot create, edit, delete or release work trackers. Also has the Quote Types page under Configuration, where they choose the QuickBooks Product/Service of each quote type. Also has the Collections tab and the invoice page behind it, where they follow up overdue payments with tasks. Also has the Audit tab of the Accountant page, where they see each driver's totals for a date range and open a driver to see each week's Subtotal, Total and Paid or Not paid. Also has the KPI tab of the Accountant page, where they see the average number of days it takes to collect a booking's Deposit and Final Payment for a date range. Also has the ROI tab of the Accountant page, where they see the revenue, costs, profit, ROI and margin of every bleacher for a date range. Also has the Vendors page, where they add, edit, delete and restore vendors. Also has the Backlog page (Request a Feature in the header menu), where they submit and edit tickets for the developers, though not delete them. Everything else on the web dashboard is hidden from this role.",
};

export const ROLE_ORDER: WebRole[] = [
  "admin",
  "account_manager",
  "accountant",
  "maintainer",
  "driver",
  "viewer",
  "developer",
];

export const DEFAULT_NOTES: Record<PermissionLevel, string> = {
  full: "This role has full access — they can view, create, edit, and delete records.",
  read: "This role has read-only access — they can view data but cannot make any changes.",
  custom: "This role has custom access — see details below.",
  none: "This role has no access — the page or data is completely hidden from them.",
};

const full = (note?: string): PermissionAccess => ({ level: "full", note });
const read = (note?: string): PermissionAccess => ({ level: "read", note });
const custom = (note: string): PermissionAccess => ({ level: "custom", note });
const none = (note?: string): PermissionAccess => ({ level: "none", note });

const MAINTAINER_NO_ACCESS_NOTE =
  "Maintainers look after the fleet: inspections, damage reports, repairs and bleachers, plus notes on the Dashboard, the Vendors page, the Parts Inventory page and the Maintenance Settings page. Everything else in the web app is hidden from them entirely.";

// docs/specs/accountant-role.md, accountant-work-trackers.md, accountant-quotes-02 and -04: the
// Accountant has the Work Trackers pages, the driver payment window, the Accountant page and
// Quotes & Bookings read-only; docs/specs/accountant-address-book.md adds Companies & Contacts;
// docs/specs/accountant-team.md adds the Team page; docs/specs/accountant-audit-01-tab.md adds the
// Audit tab of the Accountant page. It has nothing else.
const ACCOUNTANT_NO_ACCESS_NOTE =
  "The Accountant role covers the Work Trackers pages, driver payments, the Accountant page and Quotes & Bookings, read-only, plus Companies & Contacts, where it can add and edit, and the Team page, where it edits a driver's payment info and vendor, the Vendors page, the Quote Types page under Configuration, and the Backlog page, where it submits and edits tickets. Everything else on the web dashboard is hidden from it.";

// docs/specs/dashboard-analytics-05-page.md §5: the same note for the three roles that open the
// Dashboard & Analytics page.
const DASHBOARD_ANALYTICS_READ_NOTE =
  "Opens the page and reads every figure on it, vendors and budget included. Nothing on it can be changed.";

// docs/specs/parts-inventory-page.md §7: an administrator and a maintainer may do the same on the
// Parts Inventory page, so they share one note.
const PARTS_INVENTORY_NOTE =
  "Opens the page, adds a part, changes any field of it and deletes it (the row is hidden and only a developer can bring it back). Creates a category from the Category field and renames any category. A category cannot be deleted or switched off from the app.";

// docs/specs/analytics-mcp.md §1 D2: the connector is open to every account that is not deactivated,
// whatever its role, and it reads the whole database (no per-role or per-owner limit).
const ANALYTICS_DATA_NOTE =
  "Can connect Claude and ask questions about the data. Claude can read every table in the database, not only this role's own records, except the QuickBooks connection and the connector's own log. It cannot change anything.";

// docs/specs/marketing-consent-plan.md D10: the Analytics MCP reads every table, this one included.
const MARKETING_CONSENT_NONE_NOTE =
  "Nothing in the app shows or changes consent records. Anyone who connects Claude to our data (see Ask Claude About Our Data) can still read them, like every other table.";

export const PERMISSIONS: PermissionEntry[] = [
  // Day to Day Operations
  {
    label: "Events",
    description: "This applies to the Dashboard and the Quotes & Bookings page.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "should be able to create, update, delete, and edit any events on the Quotes & Bookings page, regardless of who event is assigned to. This includes the ability to reassign events between account managers. On the Dashboard an event opens read-only: an admin can still change its colour, add or remove its bleachers, and move events between bleachers, but cannot create, edit or delete an event there. A quote or booking cannot be saved without a payment schedule, and a schedule cannot be removed; a full payment is a single installment of 100%. The first installment is due on the day the quote is first booked, whether the client signs or a manager sets it to Booked: until then it reads On signing with no date, and that installment can never be deleted. Only an admin or an accountant can set or change that date by hand, to any date at any time; an account manager cannot, and the database refuses it. Events that were already booked and not yet finished when this rule started keep the date they had. An older event that has no schedule needs one set up before it can be saved. On the Quotes & Bookings list, the three-dot menu has Export to CSV, which downloads the list as it is on screen — the filters, search and sort applied, every page of it — with the same columns.",
      ),
      account_manager: custom(
        "Account managers can freely create events on the Quotes & Bookings page, but can only edit or delete events that were created by themselves. They are able to view All events regardless of the event owner. On the Dashboard they cannot create or edit events: an event opens read-only. They can change the colour and the bleachers of an event only where they could also edit it, and can move events between bleachers. A quote or booking cannot be saved without a payment schedule, and a schedule cannot be removed; a full payment is a single installment of 100%. The first installment is due on the day the quote is first booked, whether the client signs or a manager sets it to Booked: until then it reads On signing with no date, and that installment can never be deleted. Only an admin or an accountant can set or change that date by hand, to any date at any time; an account manager cannot, and the database refuses it. Events that were already booked and not yet finished when this rule started keep the date they had. An older event that has no schedule needs one set up before it can be saved. On the Quotes & Bookings list, the three-dot menu has Export to CSV, which downloads the list as it is on screen — the filters, search and sort applied, every page of it — with the same columns.",
      ),
      developer: none(
        "Unable to even access the pages where they can see events, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: read(
        "This user will be able to see all the event and every detail but not able to create, edit, or delete any events. On the Dashboard they can open an event to read it, and its Quote button takes them to the event's page. On the Quotes & Bookings list, the three-dot menu has Export to CSV, which downloads the list as it is on screen — the filters, search and sort applied, every page of it — with the same columns.",
      ),
      driver: custom(
        "Can file a ticket to the developers from the mobile app, and edit their own for a short window afterwards. Has no access to the rest of the roadmap — they cannot see, edit or comment on anyone else's work.",
      ),
      maintainer: read(
        "The Dashboard shows events, and a maintainer can open one to read it, but cannot create, edit or delete any. They still have no Quotes & Bookings page.",
      ),
      accountant: read(
        "Opens the Quotes & Bookings list and any quote or booking and reads it — the Contract, Billing and Log tabs, and for a quote made from the website form, its Submission tab. Cannot create, edit, delete or send one. What they can change is its status, the QuickBooks Invoice Flag, the payments, the payment schedule, and the QuickBooks invoice (see those rows). On the Quotes & Bookings list, the three-dot menu has Export to CSV, which downloads the list as it is on screen — the filters, search and sort applied, every page of it — with the same columns.",
      ),
    },
  },
  // The status button on the quote card's Contract tab (QuoteStatusButton, capability changeStatus):
  // Edit and Delete's rule for an admin and an account manager; an accountant changes the status of
  // any quote — the database (guard_events_accountant_columns, migration 20261202130000) lets them
  // change the status columns of any event and no other.
  {
    label: "Quote Status",
    description:
      "The status button on the Contract tab of a quote or booking: New, Quote Sent, Quote Signed, Unsigned Changes or Lost. Click it to move the quote to another status; picking Lost asks for the reason, then offers to email the customer a rejection (see Send To Client). Use it when the status did not change by itself, for example to mark a quote signed when the client agreed some other way. The change is saved at once and written to the quote's Log. Moving a quote to Quote Signed emails finance and gives its first installment the day it was booked. The first time a quote becomes Quote Signed it gets that day as its booked date, and it keeps that date whatever its status does after. A quote that has been sent never goes back to New, and Unsigned Changes, which the system sets when a signed contract is edited, can only go to Quote Signed or Lost. A website request that is still New also offers Fresh Inbound and Responded.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "Can change the status of any quote or booking, whoever created it, but not of a deleted one.",
      ),
      account_manager: custom(
        "Can change the status only of quotes they created, the same rule as Edit and Delete. On other account managers' quotes the status is shown but cannot be changed.",
      ),
      developer: none(
        "Unable to even access the pages where they can see quotes, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none("Sees the status of a quote but cannot change it."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: full(
        "Can change the status of any quote or booking, whoever created it, but not of a deleted one. The lost reason follows from the status; the booked date is set the first time a quote is booked and kept after. Apart from the status, the QuickBooks Invoice Flag, payments and the payment schedule (see those rows), an accountant can change nothing on a quote — the database refuses every other change.",
      ),
    },
  },
  // The Booked button on a booked quote's Contract tab (BookedAtButton). Edit and Delete's rule.
  {
    label: "Booked Date",
    description:
      "The Booked button on the Contract tab of a booked quote, which shows the day the quote was booked and lets you change it. Use it to correct the day a quote was booked. Changing the status never changes this date: a quote sent again, or marked lost by mistake and signed again, keeps the day it was first booked. Picking a day saves it at once, at 12:00 in the timezone chosen in the app, and adds an 'Updated: Booked At' line to the quote's Log. The date drives the Booked column and filter on the Quotes & Bookings list, the weekly booked leaderboard and the Sales Scorecard, but only while the quote is booked.",
    category: "Day to Day Operations",
    roles: {
      admin: full("Can change the booked date of any booked quote."),
      account_manager: custom(
        "Can change the booked date only on booked quotes they created, the same rule as Edit and Delete. On other account managers' quotes the button is not shown.",
      ),
      developer: none(
        "Unable to even access the pages where they can see quotes, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none("Can read a quote but cannot change its booked date."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(
        "Cannot use the Booked button, so cannot set the booked date by hand. The date still follows the status, as it does for everyone: a quote moved to Quote Signed for the first time is stamped with that moment, and it keeps that date if it later leaves Quote Signed and comes back.",
      ),
    },
  },
  // The Signing likelihood on a New or Quote Sent quote's Contract tab (SigningLikelihoodButton,
  // docs/specs/signing-likelihood.md): everyone who opens the quote sees it; Edit and Delete's rule
  // decides who changes it. The database already refuses an accountant every column but the few
  // they own (guard_events_accountant_columns), so no policy changed for it.
  {
    label: "Signing Likelihood",
    description:
      "The Signing likelihood on the Contract tab of a quote that is New or Quote Sent: the chance, in percent, that the client signs. It shows as a number, or a dash when nobody has set one. Click it, type a whole number from 0 to 100 and press Save (or Enter); Clear takes the number away. Anything else, such as 37.5, -1, 101 or text, is refused with a message and nothing is saved. The number is not shown once the quote is Quote Signed, Unsigned Changes or Lost, and it is not shown anywhere else, such as the list or the Dashboard. A change is not written to the quote's Log.",
    category: "Day to Day Operations",
    roles: {
      admin: full("Can change the signing likelihood of any quote, but not of a deleted one."),
      account_manager: custom(
        "Can change the signing likelihood only on quotes they created, the same rule as Edit and Delete. On other account managers' quotes the number is shown but cannot be changed.",
      ),
      developer: none(
        "Unable to even access the pages where they can see quotes, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: read("Sees the signing likelihood of a quote but cannot change it."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: read(
        "Sees the signing likelihood of a quote but cannot change it: the database refuses an accountant every change except the few listed on the quote rows (status, QuickBooks flag, payments and the payment schedule).",
      ),
    },
  },
  {
    label: "QuickBooks Invoice Flag",
    description:
      "The 'QuickBooks Invoice' checkbox on the Billing tab of a quote or booking, which records by hand that the event has been invoiced in QuickBooks. It is also ticked automatically when an invoice is created from the quote (see QuickBooks Invoice (create and update)).",
    category: "Day to Day Operations",
    roles: {
      admin: full("Can tick or untick the flag on any quote or booking."),
      account_manager: full(
        "Can tick or untick the flag on any quote or booking, including ones they did not create. Bookkeeping is not the quote owner's job — whoever entered the invoice into QuickBooks is the one who marks it.",
      ),
      developer: none(
        "Unable to even access the pages where they can see quotes, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: read("Can see whether the flag is set, but the checkbox is disabled."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: full(
        "Can tick or untick the flag on any quote or booking, deleted ones included. Apart from the status, payments and the payment schedule (see those rows), it is the only thing an accountant can change on a quote or booking — the database refuses every other change.",
      ),
    },
  },
  // docs/specs/qbo-invoice-07-card-buttons.md §5: the Create invoice and Update invoice buttons.
  {
    label: "QuickBooks Invoice (create and update)",
    description:
      "The Create invoice and Update invoice buttons on the Billing tab of a quote or booking. Create makes the invoice in QuickBooks from the quote, for a booked quote that has none; Update replaces the invoice's content with the quote's current data. The invoice is saved in QuickBooks for the books and is never sent to the client. A quote that has an invoice also gets View in QuickBooks, which opens the invoice, and Check again, which re-compares the QuickBooks invoice with the quote; the card also shows when the quote was last checked. The line's Product/Service is the one assigned to the quote's type on the Quote Types page; a quote whose type has none cannot be invoiced.",
    category: "Day to Day Operations",
    roles: {
      admin: full("Can create the invoice of any booked quote and update any invoice."),
      account_manager: none(
        "Cannot create or update a QuickBooks invoice. They can still tick the QuickBooks Invoice Flag.",
      ),
      developer: none(
        "Unable to even access the pages where they can see quotes, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none("Cannot create or update a QuickBooks invoice."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: full(
        "Can create the invoice of any booked quote, on a quote of any office, and update any invoice. Update always asks first.",
      ),
    },
  },
  // docs/specs/qbo-invoice-09-banner.md §5: the red notice on a quote whose invoice needs attention;
  // docs/specs/qbo-invoice-11-counts-and-marks.md §5: and the counts and marks.
  {
    label: "QuickBooks Invoice Alerts",
    description:
      "The red notice on a quote whose QuickBooks invoice needs attention, the red count on the Accountant entry of the sidebar and on the Need attention tab of the Accountant page, and the red mark on the quote's row in the lists. A quote needs attention when its invoice in QuickBooks no longer matches the quote.",
    category: "Day to Day Operations",
    roles: {
      admin: none(
        "Does not see the invoice alerts on the quote or in the counts and marks. The Need attention tab on the Accountant page lists the same quotes, and they can open it.",
      ),
      account_manager: none("Does not see the invoice alerts."),
      developer: none(
        "Unable to even access the pages where they can see quotes, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none("Does not see the invoice alerts."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: full(
        "Sees the notice on any quote with a QuickBooks invoice, and in the counts and marks, deleted quotes excepted.",
      ),
    },
  },
  {
    label: "Payment History",
    description:
      "The payments and balances on the Billing tab of a quote or booking. Amounts come from what Stripe actually collected, so a partial payment shows as partial rather than closing the whole installment. Clicking a row opens the full record of that payment — every installment it was applied to, the reference and the notes. A deleted payment is hidden unless Show deleted is on; the reason it was deleted is shown only to those who can record payments.",
    category: "Day to Day Operations",
    roles: {
      admin: read(
        "Can see every payment on any quote — amount, payer, method and the Stripe receipt. Payments from Stripe appear on their own once the client pays; anything paid another way is entered by hand (see Record a Payment).",
      ),
      account_manager: read(
        "Exactly the same view as an administrator, on every quote, including ones they did not create.",
      ),
      developer: none(
        "Unable to even access the pages where they can see quotes, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: read(
        "Can see payments and balances, and open any payment to read it in full, but cannot change anything.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: read(
        "Can see every payment and open it to read in full, deleted payments and the reason they were deleted included. Changing payments is a separate thing — see Record a Payment.",
      ),
    },
  },
  {
    label: "Accounts Receivable",
    description:
      "The Accountant page: the AR Deposits tab lists booked events with an amount due that is scheduled to be paid after today, with the Amount Due and the Remaining Balance. Filters, search and sorting apply to it. A second tab, Need attention, lists the quotes whose QuickBooks invoice no longer matches the quote; it opens on the newest event. The Accountant page opens on the Collections tab.",
    category: "Day to Day Operations",
    roles: {
      admin: read(
        "Can open the Accountant page and see the balances of every booking. Export to CSV in the page header downloads the AR Deposits or the Need attention tab as it is on screen — search and sort applied, every page of it.",
      ),
      account_manager: none(
        "The Accountant page is for accountants and administrators. An account manager still sees a booking's balance on the Billing tab of the quote.",
      ),
      developer: none(
        "Unable to even access the pages where they can see quotes, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none(
        "The Accountant page is for accountants and administrators. A viewer still sees a booking's balance on the Billing tab of the quote.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: read(
        "Can open the Accountant page and see the balances of every booking. Export to CSV in the page header downloads the AR Deposits or the Need attention tab as it is on screen — search and sort applied, every page of it.",
      ),
    },
  },
  {
    label: "Collections",
    description:
      "The Collections tab of the Accountant page lists the bookings with an overdue payment, one open task each, with a Collections / Deposits / All switch, Show Not Due Yet and sorting. Opening one leads to its invoice page, where the accountant reads the booking, records payments, and writes the next task. Its Information tab shows the booking's task history and its files; the accountant can attach files and delete the ones attached by hand. A closed task can be deleted from the task history; the open task cannot. The page has a Messages tab with the booking's internal chat, the same as on the quote. A Customer view button shows the page the customer sees (Approved Quote, Signed Contract, Pay Invoice); signing there signs for the customer and Pay opens the online payment in a new tab. On a quote's page, an Open AR button in the header opens that booking's invoice page in a new tab. A task is created every morning for each overdue booking and closes by itself when the payment arrives. On the Dashboard, an event whose deposit is overdue wears a gold dollar badge: it is the same event that the Deposits list of Collections shows (something is overdue, but less than what is still to be paid; a booking whose whole balance is overdue is in the Collections list and has no badge). Hovering the badge says how many days the deposit is overdue, and clicking it opens that booking's invoice page in a new tab. The badge is drawn for administrators and accountants only; the accountant role alone has no Dashboard, so an accountant sees it when they also hold a role that opens the Dashboard.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "Can open Collections and every invoice page, write the next task, and record, edit and delete manual payments there. Can open the customer's page on an invoice, with Show Customer View on a quote, or by its address, sign for the customer there, and start an online payment. Sees the Open AR button on a quote, which opens that booking's invoice page in a new tab. Export to CSV in the page header downloads the list as it is on screen — the Collections / Deposits / All switch and Show Not Due Yet applied, sorted as shown. On the Dashboard they see the gold dollar badge on an event with an overdue deposit; hovering it shows the days overdue and clicking it opens the invoice page in a new tab.",
      ),
      account_manager: none(
        "The Collections tab and the invoice page are for accountants and administrators. An account manager still sees a booking's balance on the Billing tab of the quote, but not the Open AR button. The Dashboard does not show them the badge on an event with an overdue deposit.",
      ),
      developer: none(
        "Unable to even access the pages where they can see quotes, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none(
        "The Collections tab and the invoice page are for accountants and administrators. A viewer still sees a booking's balance on the Billing tab of the quote, but not the Open AR button. The Dashboard does not show them the badge on an event with an overdue deposit.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: full(
        "Can open Collections and every invoice page, write the next task, and record, edit and delete manual payments there. Can open the customer's page on an invoice, with Show Customer View on a quote, or by its address, sign for the customer there, and start an online payment. Sees the Open AR button on a quote, which opens that booking's invoice page in a new tab. Export to CSV in the page header downloads the list as it is on screen — the Collections / Deposits / All switch and Show Not Due Yet applied, sorted as shown. On the Dashboard they see the gold dollar badge on an event with an overdue deposit; hovering it shows the days overdue and clicking it opens the invoice page in a new tab.",
      ),
    },
  },
  // docs/specs/accountant-audit-01-tab.md: the Audit tab of the Accountant page.
  {
    label: "Driver Audit",
    description:
      "The Audit tab of the Accountant page. It lists every driver with their distance (in kilometres and miles), drive time, trips, Trips Subtotal and Paid (in the driver's own currency, USD or CAD, before tax) for a date range the user chooses (a preset such as This month, or any From and To dates); a week that the dates cut in half counts in full. Any column can be sorted, and a search bar finds a driver by name. Clicking a driver's row opens their weeks (Monday to Sunday) under it, each with its Bill #, Subtotal, Total with the driver's tax, and whether it has been paid; a week opens on the Work Trackers page in a new tab. Read-only: nothing on the tab changes a work tracker or a payment.",
    category: "Day to Day Operations",
    roles: {
      admin: read(
        "Can open the Audit tab and read the totals and the work trackers of any driver, including drivers who are no longer active. Export to CSV in the page header downloads the drivers table for the range and search chosen.",
      ),
      account_manager: none(
        "The Accountant page is for accountants and administrators. An account manager still reads their drivers' work trackers on the Work Trackers pages.",
      ),
      developer: none(
        "Developer is only meant to work on the developer roadmap and the Dev Tools pages.",
      ),
      viewer: none(
        "The Accountant page is for accountants and administrators. A viewer still reads work trackers on the Work Trackers pages.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: read(
        "Can open the Audit tab and read the totals and the work trackers of any driver, including drivers who are no longer active. Marking a week Paid stays on the Work Trackers pages. Export to CSV in the page header downloads the drivers table for the range and search chosen.",
      ),
    },
  },
  // docs/specs/accountant-kpi.md: the KPI tab of the Accountant page.
  {
    label: "Collection KPIs",
    description:
      "The KPI tab of the Accountant page. Two cards, Days to collect Deposit and Days to collect Final Payment: for a date range the user chooses (a preset such as This month, or any From and To dates), the average number of days between the day a payment of a booking's payment schedule was due and the day it was paid in full. Only payments paid in full count, in the range that holds the day they were paid in full; a payment paid before its due date is not counted. The numbers follow the payment schedules and payments as they are now, so editing a schedule changes them. Read-only.",
    category: "Day to Day Operations",
    roles: {
      admin: read(
        "Can open the KPI tab and read both numbers for any date range. Nothing on the tab changes a payment or a payment schedule. Export to CSV in the page header is disabled on this tab.",
      ),
      account_manager: none(
        "The Accountant page is for accountants and administrators. An account manager still sees a booking's payments on the Billing tab of the quote.",
      ),
      developer: none(
        "Developer is only meant to work on the developer roadmap and the Dev Tools pages.",
      ),
      viewer: none(
        "The Accountant page is for accountants and administrators. A viewer still sees a booking's payments on the Billing tab of the quote.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: read(
        "Can open the KPI tab and read both numbers for any date range. Nothing on the tab changes a payment or a payment schedule. Export to CSV in the page header is disabled on this tab.",
      ),
    },
  },
  // docs/specs/accountant-roi-05-tab.md and accountant-roi-07-breakdown.md §6: the ROI tab of the
  // Accountant page.
  {
    label: "Bleacher ROI",
    description:
      "The ROI tab of the Accountant page. A table of every bleacher with its revenue, costs, profit, ROI and margin for a date range the user chooses (a preset such as This month, or any From and To dates), in US dollars or in Canadian dollars as the user chooses with a switch next to the dates, a CAD amount being converted at the fixed rate 1 USD = 1.37 CAD. Revenue is what each booked event is expected to bring, counted in full on the day the event starts, shared over its bleachers; costs are the bleacher's completed work trackers, except those of the type Repair / Maintenance (their pay is already inside the repair), its repairs and GPS. The table sorts by any column, both ways. A click on the Revenue or the Costs of a bleacher opens a list of what the number is made of for the range: the events, work trackers, repairs and GPS days. The numbers follow the events, work trackers and repairs as they are now. Read-only.",
    category: "Day to Day Operations",
    roles: {
      admin: read(
        "Can open the ROI tab of the Accountant page and read the revenue, costs, profit, ROI and margin of every bleacher for a date range. Nothing on the tab changes data. A USD / CAD switch next to the dates chooses the currency of every amount. A click on the Revenue or the Costs of a bleacher lists what the number is made of: the events, the work trackers with their drivers, the repairs with their vendors, and the GPS days. Export to CSV in the page header downloads the table.",
      ),
      account_manager: none("The Accountant page is for accountants and administrators."),
      developer: none(
        "Developer is only meant to work on the developer roadmap and the Dev Tools pages.",
      ),
      viewer: none("The Accountant page is for accountants and administrators."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: read(
        "Can open the ROI tab of the Accountant page and read the revenue, costs, profit, ROI and margin of every bleacher for a date range. Nothing on the tab changes data. A USD / CAD switch next to the dates chooses the currency of every amount. A click on the Revenue or the Costs of a bleacher lists what the number is made of: the events, the work trackers with their drivers, the repairs with their vendors, and the GPS days. Export to CSV in the page header downloads the table.",
      ),
    },
  },
  {
    label: "Record a Payment",
    description:
      "Entering a payment that did not come through Stripe — a check, an ACH transfer, or a card run by hand on a terminal — and correcting it afterwards. A manual payment can be edited (amount, date, method, payer, reference, notes, installment) or deleted with a reason; a deleted payment stays on the record, no longer counts, and cannot be restored. Stripe payments cannot be edited or deleted. A negative amount is still how a refund or a bounced check is recorded. Only an administrator or an accountant can do this.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "Can record a card, ACH or check payment on any quote or booking, including a negative amount for a refund, a bounced check or a correction. Can edit and delete any manual payment on any quote or booking. Recording a refund here does not send money back through Stripe — that is done in Stripe.",
      ),
      account_manager: none(
        "No. Reading the payment history is a separate thing, and they can still do that.",
      ),
      developer: none(
        "Unable to even access the pages where they can see quotes, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none(
        "No. Reading the payment history is a separate thing, and they can still do that.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: full(
        "Can record, edit and delete any manual payment on any quote or booking — the same as an administrator.",
      ),
    },
  },
  // docs/specs/payment-schedule-admin-accountant-edit.md: who changes the payment schedule and the
  // date of its first installment.
  {
    label: "Payment Schedule",
    description:
      "The installments of a quote or booking: their due dates and their percentages. An administrator changes them on the edit page of a quote and on the Billing tab (Edit schedule). An accountant changes them on the Billing tab. The first installment is due on the day the quote is first booked and can never be deleted; only an administrator or an accountant can change its date by hand, to any date at any time, and the change is written to the quote's Log. Changing a percentage or any due date on a signed quote voids the client's signature, and the client must sign again; that includes the date of the first installment when it is changed by hand, but not the day the database writes when the quote is first booked.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "Can add, remove and change the installments of any quote or booking, on the edit page and on the Billing tab, and can set the date of the first installment to any date. The first installment itself cannot be removed, nor an installment that already holds a payment.",
      ),
      account_manager: custom(
        "Can change the installments on the edit page of the quotes they may edit, the same rule as Edit and Delete. Cannot set the date of the first installment, and the database refuses it. Reads the schedule on the Billing tab, which has no Edit schedule button for them.",
      ),
      developer: none(
        "Unable to even access the pages where they can see quotes, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: read("Can read the schedule on the Billing tab of any quote. Cannot change it."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: full(
        "Can add, remove and change the installments of any quote or booking on the Billing tab (Edit schedule), and can set the date of the first installment to any date — the same as an administrator. The first installment itself cannot be removed, nor an installment that already holds a payment.",
      ),
    },
  },
  {
    label: "Event Chat",
    description:
      "The internal chat on a quote, booking or event — the conversation staff have among themselves. Clients never see it. The person who owns the event is added to its chat automatically when the event is created and if the event changes hands; anyone else joins with the Join button, or is added when someone in the chat @mentions them (any account can be mentioned, and joins when the message is sent). Someone who leaves a chat stays out until they rejoin, including the owner. Every backlog and roadmap ticket has the same chat, in its ticket window: whoever creates a ticket is added to it, and so is every developer who auto-subscribes to new tickets; a new ticket shows there as a message from its creator. A new message in a chat someone has joined makes a sound while Dash is open in a tab, and shows a notification on their computer if they allow it. A mention or reply still unread after an hour is emailed to them once. Each person chooses for each chat: all messages, mentions and replies only, or mute, which also stops the email; nobody sees or changes someone else's choice in the app. Messages → Internal lists both kinds, a ticket's marked Backlog. Every account may read and post in every chat; only an admin can edit or delete someone else's message. Anyone who has joined a chat can add files and photos to their messages (up to 10 a message, 50 MB each), which every account can open and download; a file that was sent cannot be taken back. They can also search for a GIF and send it: the search goes from their browser to KLIPY, an outside service, which keeps the GIFs. A YouTube or Loom link in a message can be played in the chat: whoever reads it, their browser asks that site for the title and picture, and loads its player only when they press play. Emails list the files' names only. Anyone who has joined a chat can react to its messages with emojis, and can take back only their own reactions, administrators included. A reaction shows the chat as unread to the person who wrote the message, and emails nobody.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "Can read every event chat, post, join or leave, and delete or edit any message, including other people's.",
      ),
      account_manager: custom(
        "Can read every conversation, post, join any of them and leave, add someone to a chat they are in and remove someone from it, and edit or delete their own messages.",
      ),
      developer: custom(
        "Can read every conversation, post, join any of them and leave, add someone to a chat they are in and remove someone from it, and edit or delete their own messages. Sees the ticket chats; event chats need the event pages, which a developer does not have.",
      ),
      viewer: custom(
        "Can read every conversation, post, join any of them and leave, add someone to a chat they are in and remove someone from it, and edit or delete their own messages.",
      ),
      driver: none(
        "Allowed by the database, as every account is, but drivers only use the Driver Mobile App, which has no chat yet. A ticket a driver files from the app posts its notice into that ticket's chat.",
      ),
      maintainer: custom(
        "Can read every conversation, post, join any of them and leave, add someone to a chat they are in and remove someone from it, and edit or delete their own messages.",
      ),
      accountant: custom(
        "Can read every conversation, post, join any of them and leave, add someone to a chat they are in and remove someone from it, and edit or delete their own messages.",
      ),
    },
  },
  {
    label: "Quote Files",
    description:
      "The Files tab of a quote or booking — documents and photos attached to it. The app does not check the role on this tab, and neither does the database for a signed-in user.",
    category: "Day to Day Operations",
    roles: {
      admin: full("Can open, add and delete files on any quote or booking."),
      account_manager: full("Can open, add and delete files on any quote or booking."),
      developer: none(
        "Unable to even access the pages where they can see quotes, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: custom(
        "Can open, add and delete files, although the rest of the quote is read-only for a viewer — the Files tab does not check the role.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: full("Can open, add and delete files on any quote or booking."),
    },
  },
  {
    label: "Send To Client",
    description:
      "The Send button on a quote: it shows the email that goes to the customer and sends it with the quote PDF attached. Sending a quote that is New moves it to Quote Sent, whether it is sent from the quote form or from the quote page, and this is written to its Log. The same screen opens right after a quote is marked Lost, with the office's Quote lost email (no PDF): press Send to tell the customer, or Don't send to skip it — the quote stays Lost either way.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "Can send a quote to the customer and, for that send, change the To, Cc and Bcc addresses, the subject, the text of the message (only the part of the email its template leaves open, by clicking into it and typing; the rest of the email stays fixed) and the attachments (the quote PDF always stays attached). The change applies to that send only; the office's email template is not changed. The email goes out in your own name and from your own address, not the quote's account manager's. After marking a quote Lost, is offered the rejection email the same way. If that quote has no sales office, can choose which office's Quote lost email to use; the quote itself is not given an office.",
      ),
      account_manager: full(
        "Can send a quote to the customer and, for that send, change the To, Cc and Bcc addresses, the subject, the text of the message (only the part of the email its template leaves open, by clicking into it and typing; the rest of the email stays fixed) and the attachments (the quote PDF always stays attached). The change applies to that send only; the office's email template is not changed. The email goes out in your own name and from your own address, not the quote's account manager's. After marking a quote Lost, is offered the rejection email the same way. If that quote has no sales office, can choose which office's Quote lost email to use; the quote itself is not given an office.",
      ),
      developer: none(
        "Unable to even access the pages where they can see quotes, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none("Can read a quote but cannot send it to the customer."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(
        "Can read a quote but cannot send it to the customer. Sending is for administrators and account managers, so marking a quote Lost does not offer an accountant the rejection email.",
      ),
    },
  },
  {
    label: "Dashboard Cells",
    description: "This applies to the Dashboard page.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "should be able to create, update, delete, and edit any cells, regardless of who is assigned to bleacher. ",
      ),
      account_manager: custom(
        "Account managers can freely create notes on cells, and work trackers and sub-rentals from a cell, but can edit or delete only those cells that were created in the bleacher field assigned to them. They are able to view All cells regardless of the event owner.",
      ),
      developer: none(
        "Unable to even access the pages where they can see cells, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: read(
        "This user will be able to see all the cells and every detail but not able to create, edit, or delete any cells.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: custom(
        "Maintainers can add a note to any empty cell, and edit or delete only the notes they wrote themselves. Notes written by anyone else, or written before this rule existed, are read-only for them. They can create a repair from a cell with the maintenance icon, and a Repair / Maintenance work tracker with the truck icon, but not events or sub-rentals.",
      ),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Dashboard Alert Marks",
    description:
      "The red “!” on the Dashboard grid and the list of problems it shows: a scheduling conflict, missing transportation, or bleachers that do not match what was sold.",
    category: "Day to Day Operations",
    roles: {
      admin: read("Sees the marks of every alert, whoever it belongs to."),
      account_manager: read(
        "Sees the marks of every alert, whoever it belongs to. The alerts menu still lists only their own.",
      ),
      developer: none("Does not see the alert marks."),
      viewer: none("Does not see the alert marks."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none("Does not see the alert marks."),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Deleted Bleachers on the Dashboard",
    description:
      "The Show deleted bleachers switch in the Dashboard's options, off until somebody turns it on. A deleted bleacher's row is greyed and read-only for everyone: it has no +/- or Swap button, no cell of it can be opened to write a note, no work tracker can be started on it with Ctrl/Cmd+click, and none can be dragged onto it. What is already on the row can still be opened.",
    category: "Day to Day Operations",
    roles: {
      admin: read("Can show deleted bleachers. Their rows are read-only for administrators too."),
      account_manager: read("Can show deleted bleachers. Their rows are read-only."),
      developer: none("Has no Dashboard."),
      viewer: read("Can show deleted bleachers."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: read("Can show deleted bleachers. Their rows are read-only."),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Companies & Contacts",
    description:
      'This applies to the Companies & Contacts page, and to the contact, company and venue forms reached from the quote builder and the work tracker. Venues (named addresses like "Lincoln High School Stadium", picked or created from the quote form and the dashboard event modal) follow the exact same rule as contacts and companies.',
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "Can create, edit and delete any company, contact or venue, including setting the Quote Language that decides which language that contact's quotes are sent in.",
      ),
      account_manager: full(
        "Contacts, companies and venues are a shared address book, not owned records — account managers can create and edit any of them, including the Quote Language, because they are the ones speaking to the client and sending the quote.",
      ),
      developer: none(
        "Unable to even access the page, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: read(
        "This user can see companies, contacts and venues and every detail (including opening a contact's emails), but cannot create, edit or delete any of them. Enforced in the database by row-level security, so the block holds even though the page still shows the buttons — a write appears to succeed locally and is then rejected by the server.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: full(
        "Can create, edit and delete any company, contact or venue — the same as an account manager, including the Quote Language. The page has no Venues tab: a venue is added or edited from the Default Venue field of a contact. Delete hides the record; nothing is removed from the database.",
      ),
    },
  },
  // docs/specs/vendors-page.md §5: the Vendors page and the vendor window. Every role but the developer
  // opens the page; admin, account manager, maintainer and accountant add, edit, delete and restore.
  {
    label: "Vendors",
    description:
      "This applies to the Vendors page, and to the vendor window, which also opens from a driver's profile on the Team page. The page lists every vendor company with its type (Driver for the companies that employ our drivers, Repairs for repair and parts companies), status, services, contact and location, with a search, a filter for the type, a filter for the status and a switch that shows the deleted vendors instead. A vendor's window holds its name, type, status, QuickBooks connection and vendor, address, contact, services, tax numbers, notes and logo. Delete only hides a vendor, and Restore brings it back; drivers keep the vendor they were given.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "Opens the page and reads every vendor. Adds a vendor, edits any field of it including its type, deletes it and restores a deleted one. Can also add a vendor from the Vendor select of the Edit repair and New repair windows (+ Create vendor), and the new vendor is selected at once.",
      ),
      account_manager: full(
        "Adds, edits, deletes and restores any vendor, with its QuickBooks connection and vendor. Vendors do not belong to a zone, so this is not limited to the drivers an account manager looks after.",
      ),
      developer: none(
        "The Vendors page is hidden from this role. Developers are limited to the product roadmap and the Dev Tools.",
      ),
      viewer: read(
        "Opens the page, searches and filters it, can show the deleted vendors, and opens any vendor in a window that cannot be changed and has no QuickBooks section. Cannot add, edit, delete or restore: those buttons are hidden, and the database refuses a write from a viewer too.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: full(
        "Adds, edits, deletes and restores any vendor, and can change the address of a vendor, which they otherwise could do only for the address of a repair. Reads the list of QuickBooks connections to link a vendor, but only an administrator can change a connection. Can also add a vendor from the Vendor select of the Edit repair and New repair windows (+ Create vendor), and the new vendor is selected at once.",
      ),
      accountant: full(
        "Adds, edits, deletes and restores any vendor, with its QuickBooks connection and vendor. They also do this from a driver's profile on the Team page.",
      ),
    },
  },
  // The Parts Inventory page, in the sidebar right after Vendors: opened by an administrator and a
  // maintainer, nobody else, and both may do everything on it (docs/specs/parts-inventory-page.md).
  {
    label: "Parts Inventory",
    description:
      "This applies to the Parts Inventory page, in the sidebar right after Vendors. It lists the on-hand spare parts with their driver, zone, category, description, quantity, notes, unit cost and total cost, with a search box and, under the table, a row of totals (the quantity, and the cost apart for each currency). A part is added, changed and deleted in a window; deleting hides the part, and only a developer can bring it back. The Category field of that window creates a category and renames one; a category cannot be deleted or switched off from the app. It is open to administrators and maintainers only.",
    category: "Day to Day Operations",
    roles: {
      admin: full(PARTS_INVENTORY_NOTE),
      account_manager: none(
        "The Parts Inventory page is hidden from account managers. It is for administrators and maintainers only.",
      ),
      developer: none(
        "Developers do not have access to the Parts Inventory page. This role is limited to the product roadmap and the Dev Tools.",
      ),
      viewer: none("Viewers do not have access to the Parts Inventory page."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: full(PARTS_INVENTORY_NOTE),
      accountant: none(
        "The Parts Inventory page is hidden from accountants. It is for administrators and maintainers only.",
      ),
    },
  },
  {
    label: "Appearance (light or dark theme)",
    description:
      "The System, Light and Dark switch at the bottom of the sidebar. The choice changes only how the app looks to you, and is remembered in that browser. System follows your computer's setting. Everyone starts on Light.",
    category: "Day to Day Operations",
    roles: {
      admin: full("Can choose their own theme."),
      account_manager: full("Can choose their own theme."),
      developer: full("Can choose their own theme."),
      viewer: full("Can choose their own theme."),
      driver: none("The driver app has its own Appearance switch."),
      maintainer: full("Can choose their own theme."),
      accountant: full("Can choose their own theme."),
    },
  },
  {
    label: "Send Emails",
    description:
      "Replying to a contact's email from their page (the Compose button on their Emails tab, also under Emails in a quote's Communication tab, and the Reply, Reply all and Forward buttons on an email, with their box). The email goes out from your own company mailbox, so it comes from you and nobody can send as someone else. It carries the signature you set in your own Gmail (Settings > Signature), shown under what you type, with an x to leave it off one email; to change it, change it in Gmail. Files can be attached with the paperclip or dropped on the box, up to 25 MB in all (Gmail's limit); each uploads at once and Send waits until they have. What you write is saved as a draft from the first character or file, so it is still there after a reload: the x closes the box and keeps it, the bin throws it away. Your drafts and their files are seen only by you, enforced in the database. That also means your account's email has to be a @bleacherrentals.com address, whatever your role: without one the buttons are dimmed and say so. Both rules are enforced on the server, not just by the page. In the development environment an email can only go to the addresses on the Allowed Emails list. This is separate from Send To Client, which sends a quote.",
    category: "Day to Day Operations",
    roles: {
      admin: full("Can send a reply to any contact's email, from their own mailbox."),
      account_manager: full(
        "Can send a reply to any contact's email, from their own mailbox — they are the ones speaking to the client.",
      ),
      developer: none(
        "The Companies & Contacts page is hidden from this role, so there is nothing to reply to, and the server would refuse a send anyway.",
      ),
      viewer: none(
        "Viewers can read a contact's emails, but the Reply, Reply all and Forward buttons are dimmed and say why when pointed at or clicked. The server refuses the send too.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: full(
        "Can send a reply to any contact's email, from their own mailbox, the same as an account manager.",
      ),
    },
  },
  {
    label: "Pull Emails from Gmail",
    description:
      "The Pull from Gmail button on a contact's Emails tab. Nobody needs it day to day: whenever anyone creates a contact or changes a contact's email, whatever their role, the server searches every company mailbox for that address and saves the contact's past emails, with their contents, by itself (and a daily check catches any it missed). New emails are added to a contact automatically too. The button is a manual refresh for the roles below. It never pulls an address at a company domain or on the Blocked Emails list. Enforced on the server, not just by the page.",
    category: "Day to Day Operations",
    roles: {
      admin: full("Can pull any contact's emails from Gmail."),
      account_manager: full(
        "Can pull any contact's emails from Gmail — they are the ones speaking to the client.",
      ),
      developer: none(
        "The Companies & Contacts page is hidden from this role, so there is nothing to pull, and the server would refuse it anyway.",
      ),
      viewer: none(
        "Pulling saves emails onto the contact, and viewers are read-only on operational data, so the server refuses it. They can still read the emails already on a contact and open them.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: full("Can pull any contact's emails from Gmail, the same as an account manager."),
    },
  },
  {
    label: "Email Attachments",
    description:
      "The files on an email a contact sent or received, shown as cards under the email the way Gmail shows them. Pictures and PDFs open in a preview; anything else, and the download button on every card, downloads the file. Pictures inside an email's text, such as a logo, show in place. The files are fetched from the company mailbox each time someone opens one and are never stored in the app. Whoever can open the email can open its files; enforced on the server, not just by the page.",
    category: "Day to Day Operations",
    roles: {
      admin: full("Can open and download the files on any contact's email."),
      account_manager: full("Can open and download the files on any contact's email."),
      developer: none(
        "The Companies & Contacts page is hidden from this role, and the server refuses the files too.",
      ),
      viewer: full(
        "Can open and download the files on any contact's email, as they can read the email.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: full("Can open and download the files on any contact's email."),
    },
  },
  {
    label: "Calls and Texts from Allô",
    description:
      "Calls and texts in a contact's Activities, which shows All (emails, calls and texts together, newest first) or one kind at a time. A quote's Communication tab (the Messages tab on the accountant's invoice page) is the same timeline for one of the quote's contacts (a button each for main and finance), plus the quote's internal chat as read-only rows in All and in full under Internal; there it shows everything with that person, not only what is about the quote. Calls and texts list every Allô call and text with the contact's phone number, newest first, so every contact sharing an office number sees that number's history. A call opens to its AI summary, its recording and its transcript; a text shows its pictures when clicked. Recordings and pictures are fetched from Allô when opened, never stored. Read-only: calls and texts are made in Allô, and the app only copies them in. Enforced on the server and by the database, not just by the page.",
    category: "Day to Day Operations",
    roles: {
      admin: full("Can read every contact's calls and texts and play their recordings."),
      account_manager: full("Can read every contact's calls and texts and play their recordings."),
      developer: none(
        "The Companies & Contacts page is hidden from this role, and the server refuses recordings and pictures.",
      ),
      viewer: full(
        "Can read every contact's calls and texts and play their recordings. Nothing here can be changed by anyone.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: full("Can read every contact's calls and texts and play their recordings."),
    },
  },
  {
    label: "Work Trackers",

    description:
      "This applies to the Work Trackers Page and the Dashboard. A driver's week also has a Schedule button that shows that week as a grid, a row per day and the 24 hours across, with each trip's deadhead and haul drawn as long as their drive times and an hour for each teardown and setup it requires, and beside it a map of the selected day's route (click a day to choose it); it only reads, and is open to everyone who can open the driver's week. Once a driver's week has a QuickBooks bill, every work tracker of that week is locked: nobody edits, deletes, releases or changes the status of it, and nobody adds a work tracker to that week or moves one into it. The one exception is the driver of the tracker, who still does the job in the mobile app. Only an administrator can unlock one tracker, for one Save, by giving a reason; an unlock lasts two minutes at most.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "should be able to create, update, delete, and edit any work trackers, regardless of who work tracker is assigned to. This includes the ability to reassign work trackers between drivers. In a week that has a QuickBooks bill the tracker is locked: Unlock to edit asks for a reason and opens it for one Save. The change is recorded and emailed to finance@bleacherrentals.com (right away, or by a daily job when the browser could not send it), and the week shows Bill needs update until Update Bill is pressed. Nobody can clear that mark by hand. Even an administrator cannot add a work tracker to such a week or move one into it. Its pickup and drop-off addresses are locked with it: when an event's or venue's address it shares is changed, the tracker keeps the address it was billed with.",
      ),
      account_manager: custom(
        "Account managers should be able to create work trackers only on bleachers that they own. A bleacher lent to another zone (an accepted sub-rental) takes a new work tracker from the Dashboard, on the days of the sub-rental, only from an account manager of the zone that borrows it — being an account manager of the bleacher's own zone as well does not take that away. An account manager of the borrowing zone can also change that bleacher's work trackers dated inside the sub-rental. A work tracker is released by the lead of the bleacher's zone, and one dated inside a sub-rental also by the lead of the borrowing zone. Release All on a driver's week is open to every zone lead. They should be able to view all work trackers. They cannot change, delete, release or move a work tracker of a week that has a QuickBooks bill, nor its addresses, nor add one to such a week.",
      ),
      developer: none(
        "Unable to even access the pages where they can see work trackers, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: read(
        "This user will be able to see all the work trackers and every detail but not able to create, edit, or delete any work trackers.",
      ),
      driver: custom(
        "(in the mobile app only) Drivers only have access to work trackers that have been released and are assigned to them. They only have the ability to change the status and submit inspection forms to this work tracker. They cannot delete a work tracker or change any other information. Once the week of a work tracker has a QuickBooks bill, they can still change its status and submit inspection forms to it, and still cannot change anything else.",
      ),
      // docs/specs/repair-work-tracker.md §4.8: a maintainer works with the type Repair / Maintenance.
      maintainer: custom(
        "Creates and manages work trackers of the type Repair / Maintenance, from a repair's window, from a service's window and from a Dashboard cell, and can change, delete, release and cancel any of them, whoever made it. Types the amount in the Line Items tab and sees the driver's rates there. Can choose any driver. Reads the other types in the same window, read-only. Has no Work Trackers page and no contact (POC) field. Cannot change, delete or release a Repair / Maintenance tracker of a week that has a QuickBooks bill.",
      ),
      accountant: custom(
        "Opens the Work Trackers pages and sees every week, every driver (without having to switch on 'See All Drivers') and every trip in full, and can open any work tracker to read it. Cannot create, edit, delete or release work trackers — there is no Release All button for them. Has no Dashboard.",
      ),
    },
  },
  {
    label: "Verify & Auto Generate",
    description:
      "Two tabs of the Work Trackers page, beside Weeks: Verify and Auto Generate (they replace the old Auto Work Trackers page; its links still work). Verify shows how good a zone's week is, whoever made its work trackers, by hand or by the model: the Dashboard (with a map of every driver's routes), Event Fulfilment, Event Bleacher Requirements, Overbooked Bleachers, Driver Workload, Driver Availability and, after the week, Proof of Delivery (see GPS Proof of Delivery). Auto Generate is the AI planner: pick a zone and a week, and Generate work trackers plans the trips the zone's bleachers need that week as draft Trip work trackers: a driver can do several trips a day, one bleacher at a time, up to 12 hours from leaving home to getting back (counting an hour for each setup and teardown), on days the bleacher is free and the driver is available, filling employees' days before contractors' (drivers paid through a vendor), then preferring the least driving. Each gets its driver, day, suggested times, road distances and drive times (Google, avoiding tolls), and Hauling, Setup and Teardown line items at the driver's rates. Running it again makes no duplicates. Advanced settings holds how it plans, for every zone: how strongly employees come before contractors, least distance or least drive time, the longest day, setup and teardown times, the hour the day starts, and the search time; each shows whether it is the default, and the next run uses them. The model's drafts for a zone and week can be deleted in one go; a tracker saved in the work tracker modal counts as hand-made and is kept. It shows each step while it runs, then what it made, with links to Verify and the run. Auto Generate's panel holds what the model needs: Driver Data, Event Data and Bleacher Data (each trip's pickup and drop-off address), where missing addresses can be fixed and a driver can be left out of the model; Advanced settings; Runs; and the bulk delete of its drafts. Every Create is recorded with what it planned (Auto Generate → Runs): who ran it, the version and settings, and for each trip whether it was kept, edited (and how) or deleted. Saving changes to, or deleting, a work tracker the model made asks why (optional), and so does deleting the model's drafts in bulk; the answers show on Runs. Apart from those fixes, the reasons and creating work trackers, both tabs only read.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "Has both tabs, picks any zone and week, sees every page and check, and generates the draft work trackers for it. Can delete the drafts the model made for the selected zone and week in one go. Can change the Advanced settings, or reset any of them to its default. Sees every run on Auto Generate → Runs; bulk deleting the model's drafts marks that zone and week's runs discarded. Can fix the home address of any driver on Driver Data, and remove any driver from the model or add them back. Can fix the address of any event on Event Data, and any pickup or drop-off address on Bleacher Data.",
      ),
      account_manager: custom(
        "Has both tabs, picks any zone and week, sees every page and check, and generates the draft work trackers for it. Sees how many of the week's work trackers the model made, but cannot delete the model's drafts in bulk (administrators only for now). Can read the Advanced settings but not change them. Sees every run on Auto Generate → Runs, and is asked why (optionally) when changing or deleting a model-made work tracker, like an administrator. On Driver Data they can fix a driver's home address, and remove a driver from the model or add them back, only in a zone they manage, the same drivers they can edit on the Team page; in other zones the drivers are shown but cannot be changed. On Event Data and Bleacher Data they can fix an address only in a zone they manage, including events another account manager created; in other zones the addresses are shown but cannot be clicked.",
      ),
      developer: none("Does not have these tabs."),
      viewer: none("Opens Work Trackers for Weeks only: no Verify or Auto Generate tab."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none("Opens Work Trackers for Weeks only: no Verify or Auto Generate tab."),
    },
  },
  {
    label: "GPS Proof of Delivery",
    description:
      "Every day, each work tracker completed in the last week is checked against its bleacher's Linxup GPS: if the bleacher stood within 500 m of the drop-off after the driver tapped Complete (and before it was moved again), the work tracker's window shows 'Delivery confirmed by GPS' under its status, with when and how close. 'GPS did not see it at the drop-off' means the GPS reported from somewhere else; 'no data' means there was no GPS report to go on (no tracker on the bleacher, or none reported in time), which is not a failed delivery. Nobody enters or changes these: the daily check writes them. A driver's week on the Work Trackers page has a Proof of Delivery column, next to Pay: '✓ 120 m' when confirmed, '✗ 79 km · Main Yard' when GPS saw it elsewhere, or Waiting, No GPS, No location or Not checked yet, with the full line on hover. Verify → Proof of Delivery shows the selected zone and week as a grid, a row per driver and a column per day, each cell counting that day's trips by proof (for example 2 waiting, 1 no GPS, 1 verified); every trip counts: one not completed after its day shows as overdue, in red, one not due yet as not completed, and a cancelled, declined or abandoned one as cancelled. Its badge in the panel is verified out of the trips that are happening (cancelled ones left out). Each driver's menu opens their profile, week or schedule. Check now runs the same check at once instead of waiting for the next day.",
    category: "Day to Day Operations",
    roles: {
      admin: custom(
        "Sees the proof on every work tracker they open and the Proof of Delivery column on a driver's week. Has Verify → Proof of Delivery and can press Check now.",
      ),
      account_manager: custom(
        "Sees the proof on every work tracker they open and the Proof of Delivery column on a driver's week. Has Verify → Proof of Delivery and can press Check now.",
      ),
      developer: none("Does not open work trackers."),
      viewer: read(
        "Sees the proof on every work tracker they open and the Proof of Delivery column on a driver's week. No Verify, so no Proof of Delivery page.",
      ),
      driver: none("Not shown in the Driver Mobile App."),
      maintainer: none("Does not open work trackers."),
      accountant: read(
        "Sees the proof on every work tracker they open and the Proof of Delivery column on a driver's week. No Verify, so no Proof of Delivery page.",
      ),
    },
  },
  {
    label: "Driver Payments & QuickBooks Bills",
    description:
      "The Payment Details window on a driver's week (Work Trackers page): the payment status of the week, and the QuickBooks bill created from it.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "Can mark any driver's week Ready for Payment or back to Draft, and create or update its QuickBooks bill. A week that has a bill stays locked whatever its status. When an administrator changes a locked work tracker after the bill was made, the week shows Bill needs update until Update Bill is pressed (nobody can clear it any other way, and it stays when a tracker changed while the bill was being saved). If the week has no work trackers left, Update Bill brings the same bill to $0.",
      ),
      account_manager: full(
        "Can mark a driver's week Ready for Payment or back to Draft, and create or update its QuickBooks bill, for any driver in the list they open — their own zones' drivers, or every driver with 'See All Drivers'. Update Bill clears Bill needs update, which an administrator's change to a locked work tracker leaves on the week.",
      ),
      developer: none(
        "Unable to even access the pages where driver payments are shown, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none(
        "Cannot change a payment status or create a QuickBooks bill — the database refuses both.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: custom(
        "Can mark any driver's week Ready for Payment or back to Draft, and create or update its QuickBooks bill — for every driver, not only the ones in their zones. The bill carries the same QuickBooks Class an administrator's does. Update Bill clears Bill needs update, which an administrator's change to a locked work tracker leaves on the week. Cannot change the work trackers behind it, and cannot unlock one.",
      ),
    },
  },
  {
    label: "Driver Week Paid / Unpaid",
    description:
      "The Mark Paid / Mark Unpaid button on a driver's week, on the Work Trackers driver list, on the driver's own page and in the Payment Details window. It records by hand that the week has been paid; it does not move any money and does not change the week's payment status or its QuickBooks bill.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "Can mark any driver's week Paid, and back to Unpaid if it was a mistake. Every week starts Unpaid.",
      ),
      account_manager: none(
        "Cannot mark a week Paid or Unpaid — the button is not shown to them and the database refuses the change. They can still move a week between Draft and Ready for Payment and create its QuickBooks bill (see Driver Payments & QuickBooks Bills).",
      ),
      developer: none(
        "Unable to even access the pages where driver payments are shown, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none(
        "Cannot mark a week Paid or Unpaid — the button is not shown and the database refuses the change.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: full(
        "Can mark any driver's week Paid, and back to Unpaid if it was a mistake — for every driver, not only the ones in their zones. Every week starts Unpaid.",
      ),
    },
  },
  {
    label: "Work Tracker Attention Counts",
    description:
      "The red count next to Work Trackers in the sidebar, next to each week on the Work Trackers page, and next to each driver inside a week. It counts trackers a driver declined (never took the work on) or abandoned (took it on and handed it back), plus trackers where the driver took a different bleacher than the one assigned. Cancelled trackers are never counted. A tracker that is both is counted once.",
    category: "Day to Day Operations",
    roles: {
      admin: custom(
        "Only counted when the admin is also an active account manager, and then only for the drivers in their own zones. An admin with no zones is shown no count at all — the number is a nag about work somebody has to re-cover, and a company-wide total is not something one person can act on.",
      ),
      account_manager: custom(
        "Counts every tracker declined, abandoned or run with a different bleacher by a driver who shares a zone with them, for all time, however long ago the trip was. The count is always their own zones, even while 'See All Drivers' is switched on. It drops as those trackers are deleted, and a bleacher swap drops out as soon as they open the tracker and make the assigned and actual bleacher the same. The badge disappears once the last one is gone.",
      ),
      developer: none(
        "Unable to even access the pages where the counts are shown, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none(
        "A viewer manages no zones, so there is no work for them to re-cover and no count is shown. A viewer who is also an active account manager is counted as that account manager, for their own zones.",
      ),
      driver: none(
        "The driver's own withdrawals and bleacher swaps are reported to the account managers of their zones, not back to them in the mobile app.",
      ),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(
        "An Accountant manages no zones, so no count is shown to them — not on the sidebar, not next to a week, not next to a driver.",
      ),
    },
  },
  {
    label: "Mobile Driver App Access",
    description:
      "This only applies to being able to maintain data in the mobile app on the iOS and Android app store.",
    category: "Day to Day Operations",
    roles: {
      admin: none("Must be a driver to have access to the mobile app."),
      account_manager: none("Must be a driver to have access to the mobile app."),
      developer: none("Must be a driver to have access to the mobile app."),
      viewer: none("Must be a driver to have access to the mobile app."),
      driver: full(
        "Drivers have full access to their profile in the mobile app. They can update their driver information, vehicle information, and legal information. They can also set their availability and accept and complete work trackers.",
      ),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Repairs & Maintenance",
    description:
      "Creating and managing maintenance events for taking bleachers in for repair or scheduled maintenance. This applies to the Repairs page and the Dashboard. On the Repairs page an administrator or a maintainer adds a repair, edits its vendor, invoice number, status, currency, repair days and notes in its window, changes its status from the pill in a row, deletes it, and shows and restores deleted ones. They also add, edit and delete the services of a repair, from its open row, from its window and from the service window; a deleted service cannot be brought back. A service also keeps the repair's list of bleachers and its zone: the first service on a bleacher adds the bleacher to the repair, removing the last one takes it off, the zone is set from the first bleacher that has one, and a bleacher in another zone is refused. The first service on a bleacher also links the bleacher's open damage reports to the repair; on a Completed repair the person is asked which of the ones reported before the repair ended to close, and the ones not chosen stay open and unlinked. They also add files to a repair and delete them, in its window. On the Dashboard the same window opens from the bar of a repair, from \"+ Create\" and from the maintenance icon of a cell: an administrator and a maintainer add and change repairs there, and everyone else who opens the Dashboard only reads them.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "Can create, edit, and delete any repair or maintenance event regardless of who created it. Changes the status of any repair from the Repairs page. On the Repairs page adds, edits, deletes and restores repairs, and adds, edits and deletes their services, which also set the repair's bleachers, zone and damage report links, and adds and deletes their files. The window of a repair has a Work Tracker button that opens a new Repair / Maintenance work tracker. The window of a service has the same button, with that service's bleacher already chosen.",
      ),
      account_manager: read(
        "Can view every repair and its services, on the Repairs page and on the Dashboard, whoever created it, but cannot add, edit, delete or restore one, change its status, its services or its files.",
      ),
      developer: none(
        "Developers do not have access to repairs or maintenance data. This role is limited to the product roadmap.",
      ),
      viewer: read(
        "Can view all repair and maintenance events and their details but cannot create, edit, or delete any. Sees the status but cannot change it.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: full(
        "Can create, edit, delete, and restore any repair, including its services, bleachers and files, regardless of who created it. Uses the Repairs page to look repairs up, add them, edit their details, status and services (which also set the repair's bleachers, zone and damage report links), delete and restore them, and add and delete their files. Also adds a repair from the Dashboard, with \"+ Create\" and with the maintenance icon of a cell. The window of a repair has a Work Tracker button that opens a new Repair / Maintenance work tracker. The window of a service has the same button, with that service's bleacher already chosen.",
      ),
      // docs/specs/accountant-roi-01-access.md §2.3 (D21): read for the ROI tab, no page, no write.
      accountant: custom(
        "Has no Repairs page and cannot add, edit, delete or restore a repair, its services or its files. The database lets this role read every repair and its services, and the ROI tab of the Accountant page uses them to work out the cost of each bleacher.",
      ),
    },
  },
  // docs/specs/repairs-04-table.md §5: what the Repairs page shows. Editing comes with later specs.
  // docs/specs/repairs-05-toolbar.md §5: the Vendor filter lists every vendor (D61).
  // docs/specs/repairs-06-expanded-row.md §5: the open repair, the service window and the damage
  // report window show data the four roles already read.
  // docs/specs/repairs-07-repair-window.md §5: the repair window shows the same data, and its files
  // only to the roles the database lets read them (not the viewer).
  // docs/specs/repairs-08-status.md §5: an administrator and a maintainer change the status from the
  // pill; the account manager and the viewer see a label. The levels do not change.
  // docs/specs/repairs-09a-repair-writes.md §5: the same two roles add and edit a repair in its window,
  // delete it and restore it; the account manager and the viewer only read. The levels do not change.
  // docs/specs/repairs-09b1-services.md §5: the same two roles add, edit and delete the services of a
  // repair, which carry the amounts; their level in "Repair Costs & Vendors" becomes custom (D166).
  // docs/specs/repairs-09b2-bleachers-zone-reports.md §5: those services also keep the repair's
  // bleachers, zone and damage report links; no level changes (D188).
  // docs/specs/repairs-09b3-files.md §5: the same two roles add files to a repair and delete them in its
  // window; an account manager only opens them and a viewer does not see them; no level changes (D205).
  // docs/specs/repairs-11-dashboard.md §5: the Dashboard opens the same window from a bar, from "+ Create"
  // and from the maintenance icon of a cell; an account manager only reads (level `read` in the row above,
  // D219), a maintainer also adds a repair there (D210, D218), nobody reassigns an owner (D220), and a
  // manager opens a repair from a damage report (D217; the rows "Dashboard Cells" and "Damage Reports").
  // The account manager's read-only rule is enforced by the page only; row level security still allows
  // the write. Confirmed by the user at preflight 1.27.0 (spec repairs-09a §5).
  {
    label: "Repair Costs & Vendors",
    description:
      "What the Repairs page shows about each repair: its bleachers, zone and repair days, the status, the vendor and the invoice number, the amounts for Labor, Parts, Tax and Freight and the total, and the day the driver reported the damage. A strip above the table adds up the total cost of the tab, in Canadian and US dollars, not converted. Every role that opens the Repairs page sees all of it. The Vendor filter lists every vendor, not only the ones that have repairs. A repair opens in place to show its services, one row for each bleacher and category with its amounts. A service opens in a window with the bleacher's number, model number, type and zone, and with the damage reports it came from: who reported the damage, the damage levels, the note, the photos and whether it was resolved. A button at the end of each row opens the repair in a window of its own, with the vendor and its address, the invoice number, the status, the repair days, the zone, the bleachers, the notes, the day the damage was reported, its services with their totals and, for an administrator, an account manager and a maintainer, its files. The same window opens from the bar of a repair on the Dashboard. An administrator and a maintainer can add a repair and, in the repair window, change its vendor, invoice number, status, currency, repair days and notes; the status can also be changed from the pill in a row. Moving a repair into Completed records the moment it was completed and asks which of the open damage reports linked to the repair to close; the closed ones leave the drivers' phones, and the ones not chosen stay open and are unlinked from the repair; moving it out of Completed clears that moment and leaves the reports closed. The amounts are edited through the services: an administrator and a maintainer add, change and delete a service, with its bleacher, category, severity, description and its four amounts, and the total of the repair follows a moment later, when the server has added the services up. The total cannot be typed in. An administrator and a maintainer also add files to a repair and delete them, in the repair window. A service also decides the repair's bleachers and zone, which the table shows, and when a service puts a bleacher on a Completed repair, the person is asked which of the bleacher's open damage reports, reported before the repair ended, to close.",
    category: "Day to Day Operations",
    roles: {
      admin: custom(
        "Sees every column and the total cost strip, and opens the repair window with its files. Changes the status from the pill, adds repairs, and edits their vendor, invoice number, currency, days and notes in the window; edits the amounts through the services, while the total is calculated and cannot be typed in. Adds files to a repair and deletes them in the repair window.",
      ),
      account_manager: read(
        "Sees every column and the total cost strip, for every repair and not only the ones they created, and opens the repair window with its files. The status is a label; it cannot be changed here. The files can be opened, not added or deleted.",
      ),
      developer: none(
        "Developers do not have access to repairs or maintenance data. This role is limited to the product roadmap.",
      ),
      viewer: read(
        "Sees every column and the total cost strip, vendors included, and the name of every vendor in the Vendor filter. Opens the repair window but does not see its files. The status is a label; it cannot be changed here.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: custom(
        "Sees every column and the total cost strip, vendors included, and opens the repair window with its files. Changes the status from the pill, adds repairs, and edits their vendor, invoice number, currency, days and notes in the window; edits the amounts through the services, while the total is calculated and cannot be typed in. Adds files to a repair and deletes them in the repair window.",
      ),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Damage Reports",
    description:
      "Reporting and tracking damage to bleachers. Damage reports can be created on the web dashboard or through the Driver Mobile App.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "Can create, view, edit, and delete any damage report regardless of who created it. Can create a repair from an open report; when the repair is Completed the person is asked whether to close the report. Can also close an open report with Mark as Resolved, without creating a repair.",
      ),
      account_manager: custom(
        "Can create new damage reports and view all existing ones. Can only edit or delete damage reports they created themselves. Cannot create a repair from a report.",
      ),
      developer: none(
        "Developers do not have access to damage report data. This role is limited to the product roadmap.",
      ),
      viewer: read(
        "Can view all damage reports and their details but cannot create, edit, or delete any.",
      ),
      driver: custom(
        "Can create damage reports through the mobile app when they notice damage to a bleacher. Can view their own submitted reports but cannot edit or delete them once submitted.",
      ),
      maintainer: full(
        "Can create, view, edit, delete, and restore any damage report and its photos, regardless of who created it. Can see acknowledgements but not add them. Can create a repair from an open report; when the repair is Completed the person is asked whether to close the report. Can also close an open report with Mark as Resolved, without creating a repair.",
      ),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Annual Inspections",
    description:
      "The annual inspection due date on every bleacher, the certificate PDF that goes with it, and the Annual Inspections queue under Quality Assurance. Bleachers are flagged yellow 30 days before the date, red 7 days before, and red again once the date has passed.",
    category: "Day to Day Operations",
    roles: {
      admin: full(
        "Can record an inspection on any bleacher, correct an earlier record, upload or replace the certificate, and edit the notes. Gets no unread counter in the sidebar and no highlight on the queue — those belong to the Maintainer, who is the one being chased about the dates.",
      ),
      account_manager: custom(
        "Account managers do not have the Annual Inspections page — it belongs to the Maintainer role. They still see the annual inspection of a bleacher on the bleacher itself, in the Assets page, and can record one from there.",
      ),
      developer: none(
        "Unable to even access the pages where inspections are shown; developer is only meant to work on the developer roadmap.",
      ),
      viewer: read(
        "Can open the queue and read every inspection, its notes and its certificate, but cannot record or change one. Reads it without being notified: no counter in the sidebar and no highlight on the rows.",
      ),
      driver: none(
        "Drivers only have access to the Driver Mobile App, which has no screen for annual inspections. The pre-trip and post-trip inspections they do fill in are a separate thing entirely.",
      ),
      maintainer: full(
        "This is the role's whole job. Can record an inspection on any bleacher, correct an earlier record, upload or replace the certificate, and edit the notes. The only role that is notified: a counter in the sidebar on Annual Inspections, and a highlight on the bleachers that crossed a date since the last visit. Opening the page marks them all read, so the next visit highlights only what is new since then.",
      ),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },

  // Configuration
  {
    label: "Bleachers",
    description:
      "This applies to the Assets page. A bleacher has a model, chosen from a list of models, and an asset value in US dollars; everyone who opens the page sees both.",
    category: "Configuration",
    roles: {
      admin: full(
        "Able to create, update, delete, and edit all bleachers in the assets page. Also sets a bleacher's model, choosing it from the list or adding a new model to the list, and its asset value. A model cannot be renamed or removed from the app.",
      ),
      account_manager: read(
        "Account managers should have view only access to the assets page and should not be able to make changes to the bleachers. they should not be able to create, delete or update. only read. They can see a bleacher's model and asset value but cannot change them or add a model.",
      ),
      developer: none(
        "Unable to even access the pages where they can see bleachers, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: read(
        "This user will be able to see all the bleachers and every detail but not able to create, edit, or delete any bleachers. They can see a bleacher's model and asset value but cannot change them or add a model.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: full(
        "Can add a bleacher, edit any of its details, and delete or restore it, on the Bleachers tab of the Assets page. Also sets a bleacher's model, choosing it from the list or adding a new model to the list, and its asset value. A model cannot be renamed or removed from the app. Sees no add button or editable form on the Other Assets tab — that stays Administrator-only. The Documents tab has its own entry below.",
      ),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Driver App Documents",
    description:
      "This applies to the Documents tab of the Assets page — the documents drivers read in the mobile app.",
    category: "Configuration",
    roles: {
      admin: full("Can see, add, edit and delete documents, and upload the PDF."),
      account_manager: custom(
        "Can see, edit and delete existing documents, but has no Add Document button.",
      ),
      developer: none("Unable to even access the Assets page."),
      viewer: none("The documents are not shown to viewers."),
      driver: none("Drivers read these documents in the Driver Mobile App, not on the web."),
      maintainer: custom(
        "Can see every document, edit any of them (name, PDF, description, region, order, active) and add new ones. Cannot delete: a deleted document disappears from the driver app for good, so that stays with administrators and account managers.",
      ),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Quickbooks Connections",
    description: "This applies to the Quickbooks page.",
    category: "Configuration",
    roles: {
      admin: full(
        "Able to create, update, delete, and edit all Quickbooks connections in the Quickbooks page, and also sets, for each Canadian (CAD) connection, the QuickBooks tax code to use for every Canadian province, and the QuickBooks tax code that means 'no tax' on a Canadian invoice.",
      ),
      account_manager: none("Account managers can't even see this page even on sidebar"),
      developer: none(
        "Unable to even access the pages where they can see Quickbooks connections, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none("Viewers do not have access to the web configuration pages."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Blocked Customer Emails",
    description:
      "The Blocked Emails page: addresses whose emails can never be pulled from Gmail onto a contact, so adding someone as a contact cannot expose their mail. Every address at bleacherrentals.com or tpi-3.ca is always blocked without being listed. A customer who writes to a blocked person can still be searched. The list is shared and open to every role that uses the web app, in the sidebar right after Companies & Contacts: everyone can read it and add an address, but each address can only be edited or removed by the person who added it.",
    category: "Day to Day Operations",
    roles: {
      admin: custom(
        "Can see the whole list and add an address. Can edit or remove only the addresses they added themselves, not anyone else's. Enforced in the database by row-level security.",
      ),
      account_manager: custom(
        "Can see the whole list and add an address. Can edit or remove only the addresses they added themselves, not anyone else's. Enforced in the database by row-level security.",
      ),
      developer: custom(
        "Can see the whole list and add an address. Can edit or remove only the addresses they added themselves, not anyone else's. Enforced in the database by row-level security.",
      ),
      viewer: custom(
        "Can see the whole list and add an address. Can edit or remove only the addresses they added themselves, not anyone else's. Enforced in the database by row-level security. Being a viewer does not stop them adding an address: the list is a shared safety list, not operational data.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: custom(
        "Can see the whole list and add an address. Can edit or remove only the addresses they added themselves, not anyone else's. Enforced in the database by row-level security.",
      ),
      accountant: custom(
        "Can see the whole list and add an address. Can edit or remove only the addresses they added themselves, not anyone else's. Enforced in the database by row-level security.",
      ),
    },
  },
  {
    label: "Work Tracker Types",
    description:
      "This applies to the Work Tracker Types page under Configuration, where each of the 3 fixed work tracker types (Trip, Repair / Maintenance, Site Visit / Cleaning / Other) is assigned a QuickBooks account per connection. The 3 types themselves cannot be renamed, added, or removed — only their QuickBooks account assignment is editable, here and nowhere else.",
    category: "Configuration",
    roles: {
      admin: full(
        "Able to assign or change the QuickBooks account for each of the 3 work tracker types, per QuickBooks connection.",
      ),
      account_manager: none("Account managers can't even see this page even on sidebar"),
      developer: none(
        "Unable to even access the pages where they can see work tracker types, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none("Viewers do not have access to the web configuration pages."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  // docs/specs/qbo-invoice-12a-quote-types-page.md §4: the Product/Service of each quote type.
  {
    label: "Quote Types",
    description:
      "This applies to the Quote Types page under Configuration, where each quote type (City, Corporate, Rural …) is assigned the QuickBooks Product/Service its invoice line is sold as, per QuickBooks connection. An administrator also adds, renames and deletes the types; a type that quotes or prices use cannot be deleted.",
    category: "Configuration",
    roles: {
      admin: full(
        "Can add, rename and delete quote types (not one that quotes or prices use), and assign, change or clear the Product/Service of any quote type, per QuickBooks connection.",
      ),
      account_manager: none("Account managers can't even see this page even on sidebar"),
      developer: none(
        "Unable to even access the pages where they can see quote types, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none("Viewers do not have access to the web configuration pages."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: custom(
        "Can assign, change or clear the Product/Service of any quote type, per QuickBooks connection. Cannot add, rename or delete a quote type.",
      ),
    },
  },
  {
    label: "Pricing Matrix",
    description:
      "This applies to the Pricing Matrix page under Configuration: bleacher types (name, row count, roof type, description) and their prices. A bleacher type's description is copied onto a quote's line item when that type is added, so editing it later does not change quotes that already have it.",
    category: "Configuration",
    roles: {
      admin: full(
        "Able to create, edit, and delete bleacher types — including their description — and set their prices.",
      ),
      account_manager: none(
        "Account managers can't see this page. They see each bleacher type's description when adding a line item to a quote, and on the quote itself, but cannot change it.",
      ),
      developer: none(
        "Unable to even access the pages where they can see bleacher types, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none(
        "Viewers do not have access to the web configuration pages. They see a line item's description on quotes they can open.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Contract Templates",
    description:
      "This applies to the Terms & Conditions page under Configuration: the contract templates a quote can attach, and which one is the default. The default is the template a brand new quote starts with — anyone building a quote can still pick a different one on the quote itself.",
    category: "Configuration",
    roles: {
      admin: full(
        "Able to create, edit, and delete contract templates, and to choose which one new quotes start with.",
      ),
      account_manager: none(
        "Account managers can't see this page. They choose a contract template on a quote from the templates admins have created, and a new quote starts on the default.",
      ),
      developer: none(
        "Unable to even access the configuration pages, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none(
        "Viewers do not have access to the web configuration pages. They see the contract on quotes they can open.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Manage Inspection Form",
    description:
      "The ability to create and edit the inspection form template that drivers fill out during pickup and drop-off. This applies to the Inspection Form page under Configuration.",
    category: "Configuration",
    roles: {
      admin: full(
        "Can create, reorder, edit, and delete inspection form questions. Full control over what drivers see when completing an inspection.",
      ),
      account_manager: none("Account managers can't even see this page even on sidebar"),
      developer: none(
        "Developers do not have access to the Inspection Form page. This role is limited to the product roadmap.",
      ),
      viewer: none("Viewers do not have access to the web configuration pages"),
      driver: none(
        "Drivers do not have access to the web configuration pages. They interact with the inspection form only when completing inspections in the mobile app.",
      ),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Complete Inspections",
    description:
      "The ability to fill out and submit inspection forms when picking up or dropping off a bleacher. This happens in the Driver Mobile App.",
    category: "Day to Day Operations",
    roles: {
      admin: read(
        "Admins can view all completed inspections on the web dashboard but do not fill out inspections themselves.",
      ),
      account_manager: read(
        "Account managers can view completed inspections for drivers assigned to them but do not fill out inspections themselves.",
      ),
      developer: none(
        "Developers do not have access to inspection data. This role is limited to the product roadmap.",
      ),
      viewer: read(
        "Viewers can see all completed inspections and their details but cannot submit or modify them.",
      ),
      driver: custom(
        "Drivers submit inspections through the mobile app when picking up or dropping off a bleacher. They can only submit inspections for work trackers assigned to them. Once submitted, an inspection cannot be edited or deleted by the driver.",
      ),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Zone Manager",
    category: "Configuration",
    roles: {
      admin: full("Able to create, update, delete, and edit all zones in the Zone Manager page."),
      account_manager: none("Account managers can't see zones page."),
      developer: none(
        "Unable to even access the pages where they can see zones, and developer is only meant to work on the developer roadmap.",
      ),
      viewer: none("Viewers do not have access to the web configuration pages."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Maintenance Settings",
    description:
      "This applies to the Maintenance Settings page under Configuration, for the options that only administrators and maintainers may set. Every tab on the page is one option and has its own row below it (Damage Categories, Maintenance Budget); a tab added later is listed here with who may change it.",
    category: "Configuration",
    roles: {
      admin: full("Opens the Maintenance Settings page and every tab on it."),
      account_manager: none(
        "The Maintenance Settings page is hidden from account managers. It is for administrators and maintainers only.",
      ),
      developer: none(
        "Developers do not have access to the Maintenance Settings page. This role is limited to the product roadmap and the Dev Tools.",
      ),
      viewer: none("Viewers do not have access to the web configuration pages."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: full(
        "Opens the Maintenance Settings page and every tab on it. It is the one page they have under Configuration.",
      ),
      accountant: none(
        "The Maintenance Settings page is hidden from accountants. Under Configuration they only have the Quote Types page.",
      ),
    },
  },
  {
    label: "Damage Categories",
    description:
      "The Damage Categories tab of the Maintenance Settings page: the list of categories that damage reports and repair lines are sorted into (Tires, Wiring, Jacks and so on), with each one's status. A category is added with a name that no other category has, whatever the case, and can be renamed, but the name of a category that a damage report or a repair line refers to cannot be changed: its Edit button is disabled, and the database refuses the rename of a used category as well, so another client cannot get around it. A category is never deleted: Deactivate switches it off, so it is no longer offered for new damage reports and repairs while the ones that already have it keep it, and Reactivate brings it back, a used category included. This applies to the tab; the database refuses a write from any other role.",
    category: "Configuration",
    roles: {
      admin: custom(
        "Adds a category, deactivates it and reactivates it, including one that is already on damage reports and repairs. Renames a category only while no damage report and no repair line refers to it; after that its name is locked: Edit is disabled and the database refuses the rename too.",
      ),
      account_manager: none(
        "The Maintenance Settings page is hidden from account managers. They still see the categories where they are used, on the Repairs page.",
      ),
      developer: none(
        "Developers do not have access to the Maintenance Settings page. This role is limited to the product roadmap and the Dev Tools.",
      ),
      viewer: none(
        "Viewers do not have access to the web configuration pages. They still see the categories where they are used, on the Repairs page.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: custom(
        "Adds a category, deactivates it and reactivates it, the same as an administrator. Renames a category only while no damage report and no repair line refers to it; after that its name is locked: Edit is disabled and the database refuses the rename too.",
      ),
      accountant: none(
        "The Maintenance Settings page is hidden from accountants. Under Configuration they only have the Quote Types page.",
      ),
    },
  },

  {
    label: "Maintenance Budget",
    description:
      "The Budget tab of the Maintenance Settings page: the yearly maintenance budget that the Dashboard & Analytics page compares the spend with. A budget has a year (any four-digit year), a currency (USD, which is the usual one, or CAD) and an amount above 0. There is one budget per year and currency, so a second budget with the same year and currency is refused. A budget can be edited at any time, its year, currency and amount alike, and cannot be deleted. When a year has both a USD and a CAD budget, Dashboard & Analytics joins them into one by adding the CAD one to the USD one at 1 USD = 1.37 CAD; when it has only one, that one is used (a CAD one converted at the same rate). This applies to the tab; the database refuses a write from any other role.",
    category: "Configuration",
    roles: {
      admin: custom(
        "Adds a budget for any year and edits any budget at any time: its year, currency and amount. Cannot delete a budget; nobody can.",
      ),
      account_manager: none(
        "The Maintenance Settings page is hidden from account managers. It is for administrators and maintainers only.",
      ),
      developer: none(
        "Developers do not have access to the Maintenance Settings page. This role is limited to the product roadmap and the Dev Tools.",
      ),
      viewer: none(
        "Viewers do not have access to the web configuration pages. They still read the yearly budget on the Dashboard & Analytics page.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: custom(
        "Adds a budget for any year and edits any budget at any time: its year, currency and amount, the same as an administrator. Cannot delete a budget; nobody can.",
      ),
      accountant: none(
        "The Maintenance Settings page is hidden from accountants. Under Configuration they only have the Quote Types page.",
      ),
    },
  },

  // Team Management
  {
    label: "Invite Team Members",
    description: "The ability to add new users to the system. This applies to the Team page.",
    category: "Team Management",
    roles: {
      admin: full("Can invite any type of team member, including other admins."),
      account_manager: custom(
        "Can invite new team members, but can only give them the Account Manager, Driver or Viewer role. Administrator, Developer, Maintainer and Accountant are granted by an admin only, so they are not offered.",
      ),
      developer: none(
        "Developers do not have access to the Team page. This role is limited to the product roadmap.",
      ),
      viewer: none(
        "Viewers cannot invite team members. They have read-only access across the platform.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none("Can open the Team page but cannot add anyone."),
    },
  },
  {
    label: "Edit Team Members",
    description:
      "The ability to view and modify team member profiles, role assignments, and driver assignments. This applies to the Team page.",
    category: "Team Management",
    roles: {
      admin: full(
        "Can view and edit all information for every team member, including changing roles, reassigning drivers between managers, and setting an account manager's default sales office.",
      ),
      account_manager: custom(
        "Can view every team member's profile, but can only edit driver data for drivers assigned to themselves. Can assign an unassigned driver to themselves, but cannot reassign a driver who is already assigned to another manager. Their own default sales office is admin-set only — they can see it but not change it.",
      ),
      developer: none(
        "Developers do not have access to the Team page. This role is limited to the product roadmap.",
      ),
      viewer: read("Can view all team member profiles and details, but cannot make any changes."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(
        `${MAINTAINER_NO_ACCESS_NOTE} The one exception: a maintainer sees a driver's rates inside a Repair / Maintenance work tracker, and the Team page stays closed.`,
      ),
      accountant: custom(
        "Sees every team member in the list but opens only drivers. On a driver they can change the payment info (currency, unit, tax, rates and tiers, deadhead, setup, teardown), the vendor company and the driver type, and can read the zones, phone, home address, vehicle and documents without changing them. They can also create, edit and delete vendor companies (a deleted vendor is hidden, not removed), including the QuickBooks connection and QuickBooks vendor it is linked to. They cannot change a driver's name, zones or roles, and cannot open anyone who is not a driver. Roles add up: someone who is also an account manager can also add a driver to their own zones. The vendor window also holds a vendor's type, address, contact, services, status and notes, and the same vendors are managed on the Vendors page.",
      ),
    },
  },
  {
    label: "Deactivate Team Members",
    description:
      "The ability to deactivate user accounts, removing their access to the system. This applies to the Team page.",
    category: "Team Management",
    roles: {
      admin: full(
        "Only admins can deactivate team members. This is an admin-exclusive action to prevent accidental loss of access.",
      ),
      account_manager: none(
        "Account managers cannot deactivate team members. Only admins have this ability.",
      ),
      developer: none(
        "Developers do not have access to the Team page. This role is limited to the product roadmap.",
      ),
      viewer: none(
        "Viewers cannot deactivate team members. They have read-only access across the platform.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none("Can open the Team page but cannot deactivate anyone."),
    },
  },

  // Scorecards
  {
    label: "Sales Scorecard",
    description:
      "View account manager performance numbers such as booked revenue, margins, and other sales metrics. This applies to the Sales Scorecard page.",
    category: "Scorecards",
    roles: {
      admin: full("Can view all account manager sales numbers and performance metrics."),
      account_manager: read(
        "Can view all account manager sales numbers, including their own and other managers' performance.",
      ),
      developer: none(
        "Developers do not have access to scorecard data. This role is limited to the product roadmap.",
      ),
      viewer: read("Can view all sales scorecard data but cannot make any changes."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Driver Scorecard",
    description:
      "View driver performance metrics such as on-time rates, inspection completion, and other driver stats. This applies to the Driver Scorecard page.",
    category: "Scorecards",
    roles: {
      admin: full("Can view all driver performance metrics and stats."),
      account_manager: read("Can view driver scorecard data for all drivers."),
      developer: none(
        "Developers do not have access to scorecard data. This role is limited to the product roadmap.",
      ),
      viewer: read("Can view all driver scorecard data but cannot make any changes."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  // docs/specs/dashboard-analytics-02-access-shell.md §2.5 (D31): who opens /dashboard-analytics.
  // docs/specs/dashboard-analytics-05-page.md §5: the description and the notes of the three roles
  // that open it, written once the page shows figures.
  {
    label: "Dashboard & Analytics",
    description:
      "The Dashboard & Analytics page, in the Quality Assurance menu. It adds up what the fleet's repairs cost, in US dollars (a repair paid in Canadian dollars is converted at the exchange rate of the day it starts), for a year or for all time: the total spend, the share of bleachers with no open major damage report, the average spend per bleacher, the bleachers that have an open damage report and how much of the yearly budget is used; the cost by operating zone, by bleacher model and by damage category, with a chart; the six vendors with the most labor and parts spend; and the labor, parts, tax and freight of the completed repairs. Everything on the page is read only.",
    category: "Scorecards",
    roles: {
      admin: read(DASHBOARD_ANALYTICS_READ_NOTE),
      account_manager: none(
        "Account managers do not have this page; it is hidden from them. They still read every repair on the Repairs page.",
      ),
      developer: none(
        "Developers do not have access to repairs or maintenance data. This role is limited to the product roadmap.",
      ),
      viewer: read(DASHBOARD_ANALYTICS_READ_NOTE),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: read(DASHBOARD_ANALYTICS_READ_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },

  // Development Roadmap
  {
    label: "Quarters",
    description:
      "Top-level time periods used to organize sprints and plan roadmap work. This applies to the Roadmap page.",
    category: "Development Roadmap",
    roles: {
      admin: full("Can create, edit, and delete quarters to structure the roadmap timeline."),
      account_manager: none("Account managers do not have access to roadmap planning."),
      developer: read(
        "Can view quarters to understand the roadmap timeline, but cannot create or modify them.",
      ),
      viewer: none("Viewers do not have access to the development roadmap."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Sprints",
    description:
      "Time-boxed development cycles within a quarter. Sprints contain tickets that developers work on. This applies to the Roadmap page.",
    category: "Development Roadmap",
    roles: {
      admin: full(
        "Can create, edit, and delete sprints. Full control over sprint planning and organization.",
      ),
      account_manager: none("Account managers do not have access to roadmap planning."),
      developer: read(
        "Can view sprints and the tickets within them, but cannot create, edit, or delete sprints themselves.",
      ),
      viewer: none("Viewers do not have access to the development roadmap."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Driver Satisfaction",
    description:
      "This applies to the Driver Satisfaction page, and to the survey drivers answer in the mobile app.",
    category: "Development Roadmap",
    roles: {
      admin: full(
        "Sees every response, and can create surveys and questions as well as correct a submitted response.",
      ),
      account_manager: read(
        "Can open the page and read every driver's responses and scores, but cannot change a survey, a question or a response.",
      ),
      developer: custom(
        "Creates and edits the surveys and their questions, and reads every response. Cannot alter a response a driver has submitted.",
      ),
      viewer: read(
        "Can open the page and read every driver's responses and scores, but cannot change anything.",
      ),
      driver: custom(
        "(in the mobile app only) Answers the survey, and can see their own past answers. Cannot see any other driver's responses, and has no access to the web page.",
      ),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Backlog / Tickets",
    description:
      "Individual work items that can live in the backlog or be assigned to a sprint. Tickets are visible on the Roadmap page and can be moved between the backlog and sprints.",
    category: "Development Roadmap",
    roles: {
      admin: full(
        "Can create, edit, and delete any ticket. Can move tickets between the backlog and sprints.",
      ),
      account_manager: full(
        "Can create, edit, and view tickets. Useful for submitting feature requests or bug reports directly into the backlog. Cannot delete tickets.",
      ),
      developer: full(
        "Can create, edit, and view tickets. Can move tickets between the backlog and sprints, and update ticket status as work progresses.",
      ),
      viewer: full(
        "Can view, submit and edit tickets on the Backlog page (Request a Feature in the header menu). Cannot delete tickets, move them into a sprint, or open the sprint boards.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: full(
        "Can view, submit and edit tickets on the Backlog page (Request a Feature in the header menu). Cannot delete tickets, move them into a sprint, or open the sprint boards.",
      ),
      accountant: full(
        "Can view, submit and edit tickets on the Backlog page (Request a Feature in the header menu). Cannot delete tickets, move them into a sprint, or open the sprint boards.",
      ),
    },
  },
  {
    label: "Dev Tools",
    description:
      "Internal pages under /dev-tools: Sync Health, Performance, Stripe Checkout, Damage Photos, QBO Sales Tax, Allowed Emails, Python Health, Allô Sample and Allô Backfill. They sit in the Dev Tools section of the sidebar.",
    category: "Dev Tools",
    roles: {
      admin: custom(
        "Can open Stripe Checkout, Damage Photos and QBO Sales Tax by direct link, but the Dev Tools menu is not shown in their sidebar. Sync Health, Performance, Allowed Emails, Python Health, Allô Sample and Allô Backfill are for developers only.",
      ),
      account_manager: none("Dev Tools are internal pages for developers."),
      developer: full(
        "Sees the Dev Tools section in the sidebar and can use every page in it, including Sync Health, Performance (the app's startup, connection, sync and local database timings from real sessions) Allowed Emails, Python Health (a button that checks the Python service answers) Allô Sample (shows the newest calls and texts exactly as Allô returns them, on a developer's own computer only) and Allô Backfill (copies every Allô call and text into the database; a rerun adds only what is missing). Stripe Checkout creates real checkout sessions and Damage Photos can delete stored photos.",
      ),
      viewer: custom(
        "Can open Stripe Checkout, Damage Photos and QBO Sales Tax by direct link, but the Dev Tools menu is not shown in their sidebar. Sync Health, Performance, Allowed Emails, Python Health, Allô Sample and Allô Backfill are for developers only.",
      ),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Address Backfill",
    description:
      "The Address Backfill page under Dev Tools (/dev-tools/address-backfill, opened by its link). It fills in the map position of addresses saved without one, from the administrator's own browser with the app's Google Maps key: first from an identical address that has a position, then from Google, but only when Google found that exact building, street number or named place in the row's state or province. Town centres, road centres, partial matches and addresses with no province are left alone and listed to fix by hand. It writes only the position, the place id and a blank country, never street text. Preview 20 shows what it would do and writes nothing. Every run is logged address by address, listed under Runs, and can be reverted: Revert puts back only the addresses that still hold exactly what the run wrote, so a fix someone made since is kept.",
    category: "Dev Tools",
    roles: {
      admin: full("Opens the page by its link, previews, runs the backfill and reverts a run."),
      account_manager: none("Administrators only: it changes every address and uses Google quota."),
      developer: none(
        "Can open the page with the rest of Dev Tools, but it says administrators only, and the database refuses its change log to anyone else.",
      ),
      viewer: none("Administrators only: it changes every address and uses Google quota."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },
  {
    label: "Development Email Allowlist",
    description:
      "The Allowed Emails page under Dev Tools: the addresses the development environment is allowed to email. It has no effect in production or staging.",
    category: "Dev Tools",
    roles: {
      admin: none("Only developers can see or change the list."),
      account_manager: none("Dev Tools are internal pages for developers."),
      developer: full(
        "Can add, change and remove allowed addresses. In the development environment an email to any address not on the list is not sent, and the server logs a console error naming it.",
      ),
      viewer: none("Only developers can see or change the list."),
      driver: none("Drivers only have access to the Driver Mobile App."),
      maintainer: none(MAINTAINER_NO_ACCESS_NOTE),
      accountant: none(ACCOUNTANT_NO_ACCESS_NOTE),
    },
  },

  // Data Access (docs/specs/analytics-mcp.md)
  {
    label: "Ask Claude About Our Data",
    description:
      "A connector that lets you ask Claude questions about our data, such as how many bookings were signed last month. Claude runs read-only database queries and answers; nothing can be changed. Add it in Claude under Settings → Connectors → Add custom connector, with the address your administrator gives you, and sign in with your usual login. It works for every account that is not deactivated. Claude can also ask Linxup where bleachers are now and where they stood over a past week, from their GPS trackers. Every question is logged: who asked, and which query or which bleachers and dates.",
    category: "Data Access",
    roles: {
      admin: read(ANALYTICS_DATA_NOTE),
      account_manager: read(
        "Can connect Claude and ask questions about the data. Unlike in the app, Claude is not limited to this account manager's own bookings: it can read every table in the database, except the QuickBooks connection and the connector's own log. It cannot change anything.",
      ),
      developer: read(ANALYTICS_DATA_NOTE),
      viewer: read(ANALYTICS_DATA_NOTE),
      driver: read(
        "Works for any driver whose account is not deactivated, although drivers cannot open the web dashboard: the connector is separate from the app. Claude can read every table in the database, except the QuickBooks connection and the connector's own log, and the live and past GPS positions of every bleacher. It cannot change anything.",
      ),
      maintainer: read(ANALYTICS_DATA_NOTE),
      accountant: read(ANALYTICS_DATA_NOTE),
    },
  },

  // docs/specs/marketing-consent-01-table.md §5 and marketing-consent-plan.md D9 to D11.
  {
    label: "Marketing Email Consents",
    description:
      "When a customer signs a contract they may tick an optional box to receive marketing email from Bleacher Rentals. The page stores the proof: the contact, their email, the date and time, the event, the signing and the exact text they saw. A record is never edited or deleted. No page of the app shows these records yet.",
    category: "Data Access",
    roles: {
      admin: read(
        "The database lets an administrator read the consent records, but no page of the app shows them yet. Nobody can add, change or delete a record from the app: a customer adds one by ticking the box when signing.",
      ),
      account_manager: none(MARKETING_CONSENT_NONE_NOTE),
      developer: none(MARKETING_CONSENT_NONE_NOTE),
      viewer: none(MARKETING_CONSENT_NONE_NOTE),
      driver: none(MARKETING_CONSENT_NONE_NOTE),
      maintainer: none(MARKETING_CONSENT_NONE_NOTE),
      accountant: none(MARKETING_CONSENT_NONE_NOTE),
    },
  },
];

export const CATEGORIES = [...new Set(PERMISSIONS.map((p) => p.category))];
