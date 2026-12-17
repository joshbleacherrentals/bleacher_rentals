import { describe, expect, it } from "vitest";
import { canAccessPath, mergeRoleConfigs } from "./accessConfig";

describe("the Blocked Emails page", () => {
  it("is open to every web role", () => {
    for (const role of [
      "admin",
      "account_manager",
      "viewer",
      "accountant",
      "maintainer",
      "developer",
    ] as const) {
      expect(canAccessPath([role], "/blocked-emails")).toBe(true);
    }
  });
});

describe("the Maintenance Settings page", () => {
  const page = "/maintenance-settings";

  it("is open to an administrator and a maintainer, also by a nested address", () => {
    for (const role of ["admin", "maintainer"] as const) {
      expect(canAccessPath([role], page), role).toBe(true);
      expect(canAccessPath([role], `${page}/anything`), role).toBe(true);
    }
  });

  it("is closed to every other role", () => {
    for (const role of [
      "account_manager",
      "viewer",
      "accountant",
      "developer",
      "driver",
    ] as const) {
      expect(canAccessPath([role], page), role).toBe(false);
    }
  });

  it("opens for someone who is a maintainer on top of another role, and stays closed otherwise", () => {
    expect(canAccessPath(["account_manager", "maintainer"], page)).toBe(true);
    expect(canAccessPath(["accountant", "viewer"], page)).toBe(false);
  });

  it("does not open for a path that only starts with the same letters", () => {
    expect(canAccessPath(["admin"], "/maintenance-settingsx")).toBe(false);
  });
});

// The Parts Inventory page: an administrator and a maintainer only, and the path rule compares a
// whole segment, so a longer address that merely starts with it stays closed.
describe("the Parts Inventory page", () => {
  const page = "/parts-inventory";

  it("is open to an administrator and a maintainer, also by a nested address", () => {
    for (const role of ["admin", "maintainer"] as const) {
      expect(canAccessPath([role], page), role).toBe(true);
      expect(canAccessPath([role], `${page}/anything`), role).toBe(true);
      expect(mergeRoleConfigs([role]).allowedPaths, role).toContain(page);
    }
  });

  it("is closed to every other role", () => {
    for (const role of [
      "account_manager",
      "viewer",
      "accountant",
      "developer",
      "driver",
    ] as const) {
      expect(canAccessPath([role], page), role).toBe(false);
      expect(mergeRoleConfigs([role]).allowedPaths, role).not.toContain(page);
    }
  });

  it("opens for someone who is an administrator or a maintainer on top of another role, and stays closed otherwise", () => {
    expect(canAccessPath(["account_manager", "maintainer"], page)).toBe(true);
    expect(canAccessPath(["viewer", "admin"], page)).toBe(true);
    expect(canAccessPath(["accountant", "viewer"], page)).toBe(false);
    expect(canAccessPath(["developer", "account_manager"], page)).toBe(false);
  });

  it("does not open a longer address that merely starts with it", () => {
    expect(canAccessPath(["admin"], "/parts-inventoryx")).toBe(false);
    expect(canAccessPath(["maintainer"], "/parts-inventory-x")).toBe(false);
  });

  it("keeps the landing page of the two roles that open it", () => {
    expect(mergeRoleConfigs(["admin"]).defaultRedirect).toBe("/dashboard");
    expect(mergeRoleConfigs(["maintainer"]).defaultRedirect).toBe("/dashboard");
  });
});

describe("mergeRoleConfigs — the maintainer role", () => {
  it("lets a maintainer open the annual inspections queue", () => {
    const config = mergeRoleConfigs(["maintainer"]);
    expect(config.allowedPaths).toContain("/annual-inspections");
  });

  it("lands a maintainer-only user on the dashboard, like every other role that has one", () => {
    const config = mergeRoleConfigs(["maintainer"]);
    expect(config.allowedPaths).toContain("/dashboard");
    expect(config.defaultRedirect).toBe("/dashboard");
  });

  it("lets a maintainer read their own permissions and the changelog", () => {
    const config = mergeRoleConfigs(["maintainer"]);
    expect(config.allowedPaths).toContain("/permissions");
    expect(config.allowedPaths).toContain("/changelog");
  });

  it("lets a maintainer open a bleacher to reach its annual inspection history", () => {
    expect(mergeRoleConfigs(["maintainer"]).allowedPaths).toContain("/assets");
  });

  it("lets a maintainer open damage reports and repairs", () => {
    const config = mergeRoleConfigs(["maintainer"]);
    expect(config.allowedPaths).toContain("/damage-reports");
    expect(config.allowedPaths).toContain("/repairs");
  });

  it("lets a maintainer open the roadmap backlog — and only that part of the roadmap", () => {
    const config = mergeRoleConfigs(["maintainer"]);
    expect(canAccessPath(["maintainer"], "/roadmap/backlog")).toBe(true);
    expect(canAccessPath(["maintainer"], "/roadmap")).toBe(false);
    expect(config.allowedPaths).not.toContain("/roadmap");
  });

  it("gives a maintainer nothing else — not the inspections list, work trackers or quotes", () => {
    const config = mergeRoleConfigs(["maintainer"]);
    expect(config.allowedPaths).not.toContain("/inspections");
    expect(config.allowedPaths).not.toContain("/work-trackers");
    expect(config.allowedPaths).not.toContain("/quotes-bookings");
  });

  it("shows the sidebar to a maintainer", () => {
    expect(mergeRoleConfigs(["maintainer"]).showSidebar).toBe(true);
  });

  it("takes the queue away from an account manager", () => {
    expect(mergeRoleConfigs(["account_manager"]).allowedPaths).not.toContain("/annual-inspections");
  });

  it("gives it back to an account manager who is also a maintainer", () => {
    const config = mergeRoleConfigs(["account_manager", "maintainer"]);
    expect(config.allowedPaths).toContain("/annual-inspections");
    // ...without taking away anything the account manager already had.
    expect(config.allowedPaths).toContain("/dashboard");
    expect(config.defaultRedirect).toBe("/dashboard");
  });

  it("leaves the roles that already had the page alone", () => {
    expect(mergeRoleConfigs(["admin"]).allowedPaths).toContain("/annual-inspections");
    expect(mergeRoleConfigs(["viewer"]).allowedPaths).toContain("/annual-inspections");
  });
});

describe("mergeRoleConfigs — the accountant role (Work Trackers and the Accountant page)", () => {
  it("lets an accountant open the Accountant page, Quotes & Bookings, the Work Trackers pages, the chat, Companies & Contacts, Team and the two pages every role may read", () => {
    const config = mergeRoleConfigs(["accountant"]);
    // docs/specs/accountant-quotes-11-accountant-internal-chat.md §4: /messages comes after
    // /work-trackers, and /accountant stays first so that it stays the landing page.
    // docs/specs/accountant-address-book.md §4: Companies & Contacts (/companies, /contacts)
    // follows /messages. docs/specs/accountant-team.md §6: /team follows it.
    // docs/specs/qbo-invoice-12a-quote-types-page.md §4: /qbo-quote-types follows /team.
    // docs/specs/accountant-collections-16-customer-page-view.md §3: /quote follows
    // /qbo-quote-types. docs/specs/vendors-page.md §4.5: /vendors follows /contacts.
    expect(config.allowedPaths).toEqual([
      "/accountant",
      "/quotes-bookings",
      "/work-trackers",
      "/messages",
      "/companies",
      "/contacts",
      "/vendors",
      "/team",
      "/qbo-quote-types",
      "/quote",
      "/permissions",
      "/blocked-emails",
      "/changelog",
      "/roadmap/backlog",
    ]);
  });

  // The Backlog page, reached from the header's "Request a Feature": an accountant files and edits
  // tickets there, as a maintainer does, and the sprint boards stay out of reach.
  it("lets an accountant open the roadmap backlog — and only that part of the roadmap", () => {
    expect(canAccessPath(["accountant"], "/roadmap/backlog")).toBe(true);
    expect(canAccessPath(["accountant"], "/roadmap")).toBe(false);
    expect(mergeRoleConfigs(["accountant"]).allowedPaths).not.toContain("/roadmap");
  });

  // docs/specs/accountant-collections-16-customer-page-view.md §1 and §5: the customer's page,
  // by its address and from the Show Customer View button of a quote.
  it("lets an admin, an account manager and an accountant open the customer's page, and nobody else", () => {
    for (const role of ["admin", "account_manager", "accountant"] as const) {
      expect(canAccessPath([role], "/quote/evt-1"), role).toBe(true);
    }
    for (const role of ["viewer", "maintainer", "developer", "driver"] as const) {
      expect(canAccessPath([role], "/quote/evt-1"), role).toBe(false);
    }
  });

  it("keeps the accountant's landing page the Accountant page, whatever follows it", () => {
    expect(mergeRoleConfigs(["accountant"]).defaultRedirect).toBe("/accountant");
  });

  // Companies & Contacts is /companies and /contacts, and the contact profile at /contacts/<uuid>
  // opens from the Contacts tab: the same four roles get all of it, and no other role does.
  it("lets exactly the roles that have Companies & Contacts open its pages and a contact profile", () => {
    const paths = ["/companies", "/contacts", "/contacts/00000000-0000-0000-0000-000000000000"];
    for (const role of ["admin", "account_manager", "viewer", "accountant"] as const) {
      for (const path of paths) expect(canAccessPath([role], path), `${role} ${path}`).toBe(true);
    }
    for (const role of ["developer", "maintainer", "driver"] as const) {
      for (const path of paths) expect(canAccessPath([role], path), `${role} ${path}`).toBe(false);
    }
  });

  // docs/specs/accountant-address-book.md: the accountant creates, edits and soft-deletes companies,
  // contacts and venues on /companies and /contacts. Prefix match, like every other path.
  it("lets an accountant open Companies & Contacts", () => {
    expect(canAccessPath(["accountant"], "/companies")).toBe(true);
    expect(canAccessPath(["accountant"], "/contacts")).toBe(true);
  });

  // docs/specs/accountant-team.md: the accountant opens /team, sees every user and edits a driver's
  // payment info and vendor. Prefix match, so /team/new and /team/<id>/edit/... come with it; the
  // screens guard themselves by edit access, and the database is the lock.
  it("lets an accountant open Team, a driver's profile and the new-member form by the same prefix", () => {
    expect(canAccessPath(["accountant"], "/team")).toBe(true);
    expect(
      canAccessPath(["accountant"], "/team/00000000-0000-0000-0000-000000000000/edit/driver"),
    ).toBe(true);
    expect(canAccessPath(["accountant"], "/team/new")).toBe(true);
  });

  it("keeps the Accountant page as the landing page after Team was added", () => {
    expect(mergeRoleConfigs(["accountant"]).defaultRedirect).toBe("/accountant");
  });

  it("keeps the Accountant page as the landing page after Companies & Contacts was added", () => {
    expect(mergeRoleConfigs(["accountant"]).defaultRedirect).toBe("/accountant");
  });

  it("lets an accountant open the internal chat, and /external by the same prefix (D4: reachable, a placeholder)", () => {
    expect(canAccessPath(["accountant"], "/messages/internal")).toBe(true);
    expect(
      canAccessPath(["accountant"], "/messages/internal/00000000-0000-0000-0000-000000000000"),
    ).toBe(true);
    expect(canAccessPath(["accountant"], "/messages/external")).toBe(true);
  });

  it("lands an accountant-only user on the Accountant page — there is no dashboard for them", () => {
    expect(mergeRoleConfigs(["accountant"]).defaultRedirect).toBe("/accountant");
  });

  // docs/specs/accountant-collections-09-design.md §1: the invoice page is reached through the
  // /accountant prefix, so no role gains or loses a path.
  it("lets an accountant and an admin open the Collections invoice page, and no one else", () => {
    expect(canAccessPath(["accountant"], "/accountant/invoice")).toBe(true);
    expect(canAccessPath(["admin"], "/accountant/invoice")).toBe(true);
    for (const role of [
      "account_manager",
      "developer",
      "viewer",
      "maintainer",
      "driver",
    ] as const) {
      expect(canAccessPath([role], "/accountant/invoice"), role).toBe(false);
      expect(canAccessPath([role], "/accountant"), role).toBe(false);
    }
  });

  it("keeps Work Trackers' planning tabs to administrators and account managers", () => {
    for (const path of [
      "/work-trackers/verify/dashboard",
      "/work-trackers/auto-generate",
      "/work-trackers/auto-generate/model-runs",
      "/work-trackers/verify/delivery-proof",
    ]) {
      expect(canAccessPath(["admin"], path), path).toBe(true);
      expect(canAccessPath(["account_manager"], path), path).toBe(true);
      expect(canAccessPath(["viewer", "admin"], path), path).toBe(true);
      for (const role of ["viewer", "accountant", "developer", "maintainer", "driver"] as const) {
        expect(canAccessPath([role], path), `${role} ${path}`).toBe(false);
      }
    }
    // Weeks stays open to the viewer and the accountant, including a week dated like a tab name.
    for (const role of ["viewer", "accountant"] as const) {
      expect(canAccessPath([role], "/work-trackers"), role).toBe(true);
      expect(canAccessPath([role], "/work-trackers/2026-11-23/u1"), role).toBe(true);
    }
  });

  it("lets an admin and an account manager open Auto Work Trackers, and nobody else", () => {
    expect(canAccessPath(["admin"], "/auto-work-trackers")).toBe(true);
    expect(canAccessPath(["account_manager"], "/auto-work-trackers")).toBe(true);
    for (const role of ["developer", "viewer", "maintainer", "accountant", "driver"] as const) {
      expect(canAccessPath([role], "/auto-work-trackers"), role).toBe(false);
    }
  });

  it("lets nobody open the removed Schedule Validator page", () => {
    for (const role of [
      "admin",
      "account_manager",
      "developer",
      "viewer",
      "maintainer",
      "accountant",
      "driver",
    ] as const) {
      expect(canAccessPath([role], "/schedule-validator"), role).toBe(false);
    }
  });

  it("shows the sidebar to an accountant", () => {
    expect(mergeRoleConfigs(["accountant"]).showSidebar).toBe(true);
  });

  it("gives an accountant nothing else operational", () => {
    const { allowedPaths } = mergeRoleConfigs(["accountant"]);
    for (const path of [
      "/dashboard",
      "/assets",
      "/all-work-trackers",
      "/work-tracker-types",
      "/quickbooks",
      "/stripe-connections",
      "/zones",
      "/pricing-matrix",
      "/sales-offices",
      "/terms-and-conditions",
    ]) {
      expect(allowedPaths).not.toContain(path);
    }
  });

  // docs/specs/qbo-invoice-12a-quote-types-page.md §1, §4: the Quote Types page under Configuration
  // is the only Configuration page an accountant opens.
  it("lets an admin and an accountant open Quote Types, and nobody else", () => {
    expect(canAccessPath(["admin"], "/qbo-quote-types")).toBe(true);
    expect(canAccessPath(["accountant"], "/qbo-quote-types")).toBe(true);
    for (const role of [
      "account_manager",
      "viewer",
      "maintainer",
      "developer",
      "driver",
    ] as const) {
      expect(canAccessPath([role], "/qbo-quote-types"), role).toBe(false);
    }
  });

  it("keeps an accountant out of every other Configuration page by URL", () => {
    for (const path of ["/quickbooks", "/work-tracker-types", "/zones", "/pricing-matrix"]) {
      expect(canAccessPath(["accountant"], path), path).toBe(false);
    }
  });

  // docs/specs/conversations-01-internal-chat.md D1: the viewer and the maintainer get the chat;
  // the developer and the driver get it with the backlog chat (spec 02).
  it("gives /messages to every role that syncs events, and not yet to a developer or a driver", () => {
    for (const role of ["admin", "account_manager", "viewer", "maintainer"] as const) {
      expect(mergeRoleConfigs([role]).allowedPaths, role).toContain("/messages");
    }
    for (const role of ["developer", "driver"] as const) {
      expect(mergeRoleConfigs([role]).allowedPaths, role).not.toContain("/messages");
    }
  });

  it("takes nothing away from an account manager who is also an accountant, and adds the Accountant page, Quote Types and the backlog path (already inside the account manager's /roadmap)", () => {
    const am = mergeRoleConfigs(["account_manager"]);
    const both = mergeRoleConfigs(["account_manager", "accountant"]);
    expect(both.allowedPaths).toEqual([
      ...am.allowedPaths,
      "/accountant",
      "/qbo-quote-types",
      "/roadmap/backlog",
    ]);
    expect(both.defaultRedirect).toBe("/dashboard");
  });

  it("lets an admin open the Accountant page, and nobody else but an accountant", () => {
    expect(mergeRoleConfigs(["admin"]).allowedPaths).toContain("/accountant");
    for (const role of [
      "account_manager",
      "viewer",
      "maintainer",
      "developer",
      "driver",
    ] as const) {
      expect(mergeRoleConfigs([role]).allowedPaths, role).not.toContain("/accountant");
    }
  });

  it("leaves every other role's pages exactly as they were", () => {
    // The accountant role adds a config entry; it must not edit anyone else's.
    expect(mergeRoleConfigs(["admin"]).allowedPaths).toContain("/annual-inspections");
    expect(mergeRoleConfigs(["maintainer"]).defaultRedirect).toBe("/dashboard");
    expect(mergeRoleConfigs(["developer"]).allowedPaths).toContain("/dev-tools");
  });
});

// docs/specs/dashboard-analytics-02-access-shell.md §2.1, §2.2 and §5: /dashboard-analytics is the
// page of an administrator, a viewer and a maintainer, and the path rule compares a whole segment.
describe("the Dashboard & Analytics page", () => {
  const page = "/dashboard-analytics";

  it("is open to an administrator, a viewer and a maintainer, also by a nested address", () => {
    for (const role of ["admin", "viewer", "maintainer"] as const) {
      expect(canAccessPath([role], page), role).toBe(true);
      expect(canAccessPath([role], `${page}/anything`), role).toBe(true);
      expect(mergeRoleConfigs([role]).allowedPaths, role).toContain(page);
    }
  });

  it("is closed to an account manager, a developer, an accountant and a driver", () => {
    for (const role of ["account_manager", "developer", "accountant", "driver"] as const) {
      expect(canAccessPath([role], page), role).toBe(false);
      expect(canAccessPath([role], `${page}/anything`), role).toBe(false);
      expect(mergeRoleConfigs([role]).allowedPaths, role).not.toContain(page);
    }
  });

  it("is kept by an administrator who is also a driver", () => {
    expect(canAccessPath(["admin", "driver"], page)).toBe(true);
  });

  it("is opened by a role of a person who has several, and by no other combination", () => {
    expect(canAccessPath(["account_manager", "maintainer"], page)).toBe(true);
    expect(canAccessPath(["account_manager", "accountant"], page)).toBe(false);
  });

  it("does not open for an account manager through /dashboard, which they still have", () => {
    expect(canAccessPath(["account_manager"], "/dashboard")).toBe(true);
    expect(canAccessPath(["account_manager"], "/dashboard/anything")).toBe(true);
    expect(canAccessPath(["account_manager"], page)).toBe(false);
  });

  it("sits right after /repairs in the lists of the three roles", () => {
    for (const role of ["admin", "viewer", "maintainer"] as const) {
      const { allowedPaths } = mergeRoleConfigs([role]);
      expect(allowedPaths.indexOf(page), role).toBe(allowedPaths.indexOf("/repairs") + 1);
    }
  });

  it("keeps the landing page of every role", () => {
    expect(mergeRoleConfigs(["admin"]).defaultRedirect).toBe("/dashboard");
    expect(mergeRoleConfigs(["viewer"]).defaultRedirect).toBe("/dashboard");
    expect(mergeRoleConfigs(["maintainer"]).defaultRedirect).toBe("/dashboard");
  });
});

// docs/specs/vendors-page.md D4, D8 and §4.5: /vendors is the page of every role but a developer
// (and a driver, who has no web pages), and the path rule compares a whole segment.
describe("the Vendors page", () => {
  const page = "/vendors";
  const roles = ["admin", "account_manager", "viewer", "maintainer", "accountant"] as const;

  it("is open to an administrator, an account manager, a viewer, a maintainer and an accountant", () => {
    for (const role of roles) {
      expect(canAccessPath([role], page), role).toBe(true);
      expect(canAccessPath([role], `${page}/anything`), role).toBe(true);
      expect(mergeRoleConfigs([role]).allowedPaths, role).toContain(page);
    }
  });

  it("is closed to a developer and a driver", () => {
    for (const role of ["developer", "driver"] as const) {
      expect(canAccessPath([role], page), role).toBe(false);
      expect(mergeRoleConfigs([role]).allowedPaths, role).not.toContain(page);
    }
  });

  it("is open to a developer who holds one of the five roles too", () => {
    expect(canAccessPath(["developer", "accountant"], page)).toBe(true);
    expect(canAccessPath(["admin", "driver"], page)).toBe(true);
  });

  it("does not open a longer address that merely starts with it", () => {
    expect(canAccessPath(["viewer"], "/vendors-x")).toBe(false);
    expect(canAccessPath(["viewer"], "/vendorsx")).toBe(false);
  });

  it("keeps the landing page of every role", () => {
    expect(mergeRoleConfigs(["admin"]).defaultRedirect).toBe("/dashboard");
    expect(mergeRoleConfigs(["maintainer"]).defaultRedirect).toBe("/dashboard");
    // The accountant has no /dashboard, so the first path decides: /accountant stays first.
    expect(mergeRoleConfigs(["accountant"]).defaultRedirect).toBe("/accountant");
  });

  it("comes right after /contacts in the accountant's list", () => {
    const { allowedPaths } = mergeRoleConfigs(["accountant"]);
    expect(allowedPaths.indexOf(page)).toBe(allowedPaths.indexOf("/contacts") + 1);
  });
});

describe("canAccessPath — the segment rule (docs/specs/dashboard-analytics-02-access-shell.md D2)", () => {
  it("lets a maintainer open /roadmap/backlog and a ticket under it, and not /roadmap", () => {
    expect(canAccessPath(["maintainer"], "/roadmap/backlog")).toBe(true);
    expect(canAccessPath(["maintainer"], "/roadmap/backlog/1")).toBe(true);
    expect(canAccessPath(["maintainer"], "/roadmap")).toBe(false);
  });

  it("still opens a nested address and an address with a trailing slash", () => {
    expect(canAccessPath(["admin"], "/repairs/")).toBe(true);
    expect(canAccessPath(["account_manager"], "/work-trackers/2026-09-21/abc")).toBe(true);
  });

  // The routes of src/app (2026-11-25), with a dynamic segment filled in. The segment rule must
  // give every role the same answer as the old prefix rule on each of them, so that no role loses
  // or gains a page it has today.
  const ROUTES = [
    "/accountant",
    "/accountant/invoice",
    "/all-work-trackers",
    "/annual-inspections",
    "/annual-inspections/abc",
    "/assets",
    "/assets/bleachers",
    "/assets/documents",
    "/assets/other-assets",
    "/blocked-emails",
    "/changelog",
    "/companies",
    "/companies/abc",
    "/contacts",
    "/contacts/abc",
    "/damage-reports",
    "/dashboard",
    "/dev-tools/allo",
    "/dev-tools/allo-backfill",
    "/dev-tools/email-bodies-backfill",
    "/dev-tools/contact-emails-backfill",
    "/dev-tools/email-drafts-cleanup",
    "/dev-tools/allowed-emails",
    "/dev-tools/damage-photos",
    "/dev-tools/performance",
    "/dev-tools/python-health",
    "/dev-tools/qbo-get-sales-tax",
    "/dev-tools/stripe-checkout",
    "/dev-tools/sync-health",
    "/driver-calendar",
    "/driver-satisfaction",
    "/driver-scorecard",
    "/event-dashboard",
    "/inspection-questions",
    "/inspections",
    "/inspections/abc",
    "/leaderboard",
    "/maintenance-settings",
    "/messages/external",
    "/messages/internal",
    "/messages/internal/abc",
    "/old-dashboard",
    "/parts-inventory",
    "/permissions",
    "/pricing-matrix",
    "/pricing-matrix/new",
    "/qbo-quote-types",
    "/quickbooks",
    "/quote/abc",
    "/quotes-bookings",
    "/quotes-bookings/new",
    "/quotes-bookings/abc",
    "/quotes-bookings/abc/edit",
    "/repairs",
    "/roadmap",
    "/roadmap/backlog",
    "/roadmap/backlog/1",
    "/sales-offices",
    "/scorecard",
    "/storage-locations",
    "/stripe-connections",
    "/team",
    "/team/new",
    "/team/new/maintainer",
    "/team/abc/edit/driver",
    "/terms-and-conditions",
    "/terms-and-conditions/create",
    "/work-tracker-types",
    "/work-trackers",
    "/work-trackers/2026-09-21/abc",
    "/zones",
  ];

  it("gives every role the same answer as the old prefix rule on every route that exists", () => {
    for (const role of [
      "admin",
      "account_manager",
      "developer",
      "viewer",
      "maintainer",
      "accountant",
      "driver",
    ] as const) {
      const { allowedPaths } = mergeRoleConfigs([role]);
      for (const route of ROUTES) {
        const oldAnswer = allowedPaths.some((p) => route.startsWith(p));
        expect(canAccessPath([role], route), `${role} ${route}`).toBe(oldAnswer);
      }
    }
  });
});

describe("canAccessPath — a link is shown only if its destination is reachable", () => {
  const driverProfile = "/team/00000000-0000-0000-0000-000000000000/edit/driver";

  it("matches the way the redirect guard matches: by path segment", () => {
    expect(canAccessPath(["account_manager"], driverProfile)).toBe(true);
    expect(canAccessPath(["account_manager"], "/work-trackers/2026-09-21/abc")).toBe(true);
  });

  it("lets an accountant open the driver profile — they have the Team page (docs/specs/accountant-team.md)", () => {
    expect(canAccessPath(["accountant"], driverProfile)).toBe(true);
  });

  it("still keeps a maintainer, a developer and a driver away from the driver profile", () => {
    for (const role of ["maintainer", "developer", "driver"] as const) {
      expect(canAccessPath([role], driverProfile), role).toBe(false);
    }
  });

  it("lets an accountant into the Accountant page and keeps everyone else out of it", () => {
    expect(canAccessPath(["accountant"], "/accountant")).toBe(true);
    expect(canAccessPath(["admin"], "/accountant")).toBe(true);
    expect(canAccessPath(["account_manager"], "/accountant")).toBe(false);
    expect(canAccessPath(["viewer"], "/accountant")).toBe(false);
  });

  it("lets an accountant into Quotes & Bookings: the list, a quote, and by prefix its form pages (the pages guard themselves)", () => {
    expect(canAccessPath(["accountant"], "/quotes-bookings")).toBe(true);
    expect(
      canAccessPath(["accountant"], "/quotes-bookings/00000000-0000-0000-0000-000000000000"),
    ).toBe(true);
    expect(canAccessPath(["accountant"], "/quotes-bookings/new")).toBe(true);
  });

  it("lets an accountant into the Work Trackers pages, week and driver included", () => {
    expect(canAccessPath(["accountant"], "/work-trackers")).toBe(true);
    expect(canAccessPath(["accountant"], "/work-trackers/2026-09-21/abc")).toBe(true);
  });

  it("is a union over the roles: a viewer who is also an accountant has Team, and so does an account manager who is also an accountant", () => {
    expect(canAccessPath(["viewer", "accountant"], driverProfile)).toBe(true);
    expect(canAccessPath(["accountant", "account_manager"], driverProfile)).toBe(true);
  });

  it("answers no when there are no roles", () => {
    expect(canAccessPath([], "/work-trackers")).toBe(false);
  });
});
