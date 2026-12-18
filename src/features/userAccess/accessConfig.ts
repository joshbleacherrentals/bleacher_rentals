import type { WebRole } from "./logic/determineAccess";
import { pathMatches } from "./logic/pathMatches";

type RoleConfig = {
  allowedPaths: string[];
  showSidebar: boolean;
};

export type MergedAccessConfig = {
  allowedPaths: string[];
  /** Paths under an allowed prefix that these roles still may not open (see RESTRICTED_PATHS). */
  deniedPaths: string[];
  defaultRedirect: string;
  showSidebar: boolean;
};

/**
 * Pages inside a prefix some roles have, kept to fewer roles. Work Trackers' planning tabs (Verify,
 * with Proof of Delivery, and Auto Generate) sit under /work-trackers, which the
 * viewer and the accountant open for Weeks, but only administrators and account managers plan.
 */
const RESTRICTED_PATHS: { prefix: string; roles: WebRole[] }[] = [
  { prefix: "/work-trackers/verify", roles: ["admin", "account_manager"] },
  { prefix: "/work-trackers/auto-generate", roles: ["admin", "account_manager"] },
];

const ROLE_CONFIG: Record<WebRole, RoleConfig> = {
  admin: {
    allowedPaths: [
      "/dashboard",
      "/quotes-bookings",
      "/accountant",
      "/team",
      "/assets",
      "/damage-reports",
      "/inspections",
      "/annual-inspections",
      "/repairs",
      "/dashboard-analytics",
      "/work-trackers",
      "/all-work-trackers",
      "/auto-work-trackers",
      "/scorecard",
      "/driver-scorecard",
      "/driver-satisfaction",
      "/leaderboard",
      "/driver-calendar",
      "/zones",
      "/inspection-questions",
      "/quickbooks",
      "/work-tracker-types",
      "/qbo-quote-types",
      "/event-dashboard",
      "/roadmap",
      "/permissions",
      "/dev-tools",
      "/sales-offices",
      "/storage-locations",
      "/maintenance-settings",
      "/terms-and-conditions",
      "/pricing-matrix",
      "/quote",
      "/companies",
      "/contacts",
      "/vendors",
      "/parts-inventory",
      "/messages",
      "/stripe-connections",
      "/automatic-emails",
      "/blocked-emails",
      "/changelog",
    ],
    showSidebar: true,
  },
  account_manager: {
    allowedPaths: [
      "/dashboard",
      "/quotes-bookings",
      "/assets",
      "/team",
      "/damage-reports",
      "/inspections",
      "/repairs",
      "/work-trackers",
      "/all-work-trackers",
      "/auto-work-trackers",
      "/scorecard",
      "/driver-scorecard",
      "/driver-satisfaction",
      "/leaderboard",
      "/driver-calendar",
      "/event-dashboard",
      "/roadmap",
      "/sales-offices",
      "/permissions",
      "/quote",
      "/companies",
      "/contacts",
      "/vendors",
      "/messages",
      "/blocked-emails",
      "/changelog",
    ],
    showSidebar: true,
  },
  developer: {
    // All of /dev-tools: the developer's Dev Tools sidebar section lists every
    // page under it. Sync Health keeps its own page gate on top of this.
    allowedPaths: [
      "/roadmap",
      // Messages → Internal: the backlog chat (docs/specs/conversations-01-internal-chat.md §10).
      "/messages",
      "/blocked-emails",
      "/changelog",
      "/driver-satisfaction",
      "/dev-tools",
    ],
    showSidebar: true,
  },
  viewer: {
    allowedPaths: [
      "/dashboard",
      "/quotes-bookings",
      "/assets",
      "/team",
      "/damage-reports",
      "/inspections",
      "/annual-inspections",
      "/repairs",
      "/dashboard-analytics",
      "/work-trackers",
      "/all-work-trackers",
      "/scorecard",
      "/driver-scorecard",
      "/driver-satisfaction",
      "/leaderboard",
      "/driver-calendar",
      "/roadmap",
      "/dev-tools",
      "/sales-offices",
      "/permissions",
      // docs/specs/conversations-01-internal-chat.md D1: the internal chat, as for an account
      // manager. The prefix also reaches /messages/external, which the sidebar does not offer them.
      "/messages",
      "/companies",
      "/contacts",
      "/vendors",
      "/blocked-emails",
      "/changelog",
    ],
    showSidebar: true,
  },
  maintainer: {
    // The annual inspection queue is the heart of this role's job, plus damage reports and
    // repairs (docs/specs/maintainer-damage-and-maintenance.md). /permissions so they can read
    // what they are allowed to do, and /changelog so a release note is not invisible to them.
    // /dashboard so they can write notes in cells (docs/specs/maintainer-dashboard-cells.md);
    // with it, defaultRedirect lands them there, the same as every other role that has one.
    // /roadmap/backlog (not all of /roadmap): they file and edit backlog tickets, reached from the
    // header's "Request a Feature". The sprint boards stay out of reach — nothing of them syncs.
    // /dashboard-analytics: the Dashboard & Analytics page of maintenance figures, which this role
    // is made for (docs/specs/dashboard-analytics-02-access-shell.md). Paths match by whole
    // segment (pathMatches), so /dashboard does not open it.
    // /vendors: the Vendors page, where they list, add and edit the repair and driver vendors
    // (docs/specs/vendors-page.md D4, D5).
    // /parts-inventory: the Parts Inventory page, which only an administrator and a maintainer
    // open. Nobody else has it.
    // /maintenance-settings: the Maintenance Settings page under Configuration, for the options
    // that only an administrator and a maintainer set. Nobody else has it.
    allowedPaths: [
      "/dashboard",
      "/annual-inspections",
      "/damage-reports",
      "/repairs",
      "/dashboard-analytics",
      "/vendors",
      "/parts-inventory",
      "/maintenance-settings",
      "/permissions",
      "/blocked-emails",
      "/changelog",
      "/assets",
      "/roadmap/backlog",
      // docs/specs/conversations-01-internal-chat.md D1: the internal chat, as for an account manager.
      "/messages",
    ],
    showSidebar: true,
  },
  accountant: {
    // docs/specs/accountant-work-trackers.md: the Work Trackers pages (every week, every driver,
    // the payment modal, read-only work tracker details). docs/specs/accountant-quotes-02: the
    // Accountant page (AR and AR Deposits). docs/specs/accountant-quotes-04: Quotes & Bookings,
    // read-only — the prefix also reaches /new and /{id}/edit, which guard themselves by
    // capability. docs/specs/accountant-quotes-11: /messages, the internal chat — the prefix also
    // reaches /messages/external, a placeholder the sidebar does not offer them (D4).
    // docs/specs/accountant-address-book.md: /companies and /contacts, where they create, edit and
    // soft-delete companies, contacts and venues. docs/specs/accountant-team.md: /team — the prefix
    // also reaches /team/new and /team/{id}/edit/..., which guard themselves by edit access (the
    // list is every user, a profile opens for a driver only, and the database is the lock).
    // docs/specs/qbo-invoice-12a-quote-types-page.md: /qbo-quote-types, the one Configuration page
    // they open. docs/specs/accountant-collections-16-customer-page-view.md: /quote, the customer's
    // page, which they open by its address and with Show Customer View on a quote (admin and account
    // manager have it too). Plus the two pages every role may read. Not /all-work-trackers or
    // /work-tracker-types. With no
    // /dashboard, defaultRedirect falls through
    // to the first path here, so /accountant must stay first. This must not be empty:
    // useAccessRedirect would bounce a user with no allowed path forever (the driver's [] is safe
    // only because a driver-only user is blocked before this config is read).
    allowedPaths: [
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
      // /roadmap/backlog (not all of /roadmap): they file and edit backlog tickets, reached from the
      // header's "Request a Feature", as a maintainer does. The sprint boards stay out of reach.
      "/roadmap/backlog",
    ],
    showSidebar: true,
  },
  driver: {
    allowedPaths: [],
    showSidebar: false,
  },
};

export function mergeRoleConfigs(roles: WebRole[]): MergedAccessConfig {
  const pathSet = new Set<string>();
  let showSidebar = false;

  for (const role of roles) {
    const config = ROLE_CONFIG[role];
    for (const path of config.allowedPaths) {
      pathSet.add(path);
    }
    if (config.showSidebar) showSidebar = true;
  }

  const allowedPaths = [...pathSet];
  const deniedPaths = RESTRICTED_PATHS.filter(
    (r) => !r.roles.some((role) => roles.includes(role)),
  ).map((r) => r.prefix);
  const defaultRedirect = allowedPaths.includes("/dashboard")
    ? "/dashboard"
    : (allowedPaths[0] ?? "/");

  return { allowedPaths, deniedPaths, defaultRedirect, showSidebar };
}

/**
 * Whether a merged config lets its roles open `pathname`: under an allowed path and under no denied
 * one, both by path segment (`pathMatches`). The one check for the redirect guard and for links.
 */
export function isPathAllowed(config: MergedAccessConfig, pathname: string): boolean {
  if (config.deniedPaths.some((p) => pathMatches(p, pathname))) return false;
  return config.allowedPaths.some((p) => pathMatches(p, pathname));
}

/**
 * Whether these roles may open `pathname`, matched the way `useAccessRedirect` matches it (by
 * path segment: the address equals an allowed path or continues it after a slash, see
 * `pathMatches`). For UI that links somewhere: a link whose destination would bounce the user
 * straight back out is a button that does nothing, so it is not shown.
 */
export function canAccessPath(roles: WebRole[], pathname: string): boolean {
  return isPathAllowed(mergeRoleConfigs(roles), pathname);
}
