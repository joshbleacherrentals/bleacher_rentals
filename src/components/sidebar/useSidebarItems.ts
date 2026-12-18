import {
  LayoutDashboard,
  FileText,
  Users,
  Truck,
  ClipboardList,
  BarChart3,
  Trophy,
  CalendarDays,
  ClipboardCheck,
  MapPinned,
  ShieldAlert,
  ShieldCheck,
  BookText,
  Settings,
  Building2,
  ScrollText,
  CreditCard,
  DollarSign,
  BookUser,
  Warehouse,
  MessageSquare,
  Mails,
  Sparkles,
  Layers,
  Activity,
  Gauge,
  Wrench,
  ImageIcon,
  Receipt,
  MailCheck,
  MailX,
  Tags,
  Terminal,
  PhoneCall,
  DatabaseBackup,
  Store,
  Boxes,
  SlidersHorizontal,
} from "lucide-react";
import { QuickBooksIcon } from "@/components/Icons";
import type { WebRole } from "@/features/userAccess/logic/determineAccess";

type SidebarButtonItem = {
  type: "button";
  key: string;
  label: string;
  href: string;
  /** Other path prefixes that keep this item highlighted, for a section spread over several pages. */
  activePrefixes?: string[];
  icon: React.ComponentType<any>;
  /**
   * Which roles may see this button when it sits inside a section. Absent means everyone who can
   * see the section. Every button of the Configuration section must say, because the accountant
   * sees that section too (docs/specs/qbo-invoice-12a-quote-types-page.md).
   */
  roles?: WebRole[];
};

export type SidebarDropdownChild = {
  label: string;
  href: string;
  /**
   * Which roles may see this child. Absent means everyone who can see the
   * parent — the case for every child that predates the maintainer role.
   */
  roles?: WebRole[];
};

type SidebarDropdownItem = {
  type: "dropdown";
  key: string;
  label: string;
  icon: React.ComponentType<any>;
  children: SidebarDropdownChild[];
};

type SidebarSectionItem = {
  type: "section";
  key: string;
  label: string;
  icon: React.ComponentType<any>;
  children: SidebarItemConfig[];
};

export type SidebarItemConfig = SidebarButtonItem | SidebarDropdownItem | SidebarSectionItem;

const ALL_ITEMS: SidebarItemConfig[] = [
  {
    type: "button",
    key: "dashboard",
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    type: "button",
    key: "quotes-bookings",
    label: "Quotes & Bookings",
    href: "/quotes-bookings",
    icon: FileText,
  },
  {
    type: "button",
    key: "team",
    label: "Team",
    href: "/team",
    icon: Users,
  },
  {
    type: "button",
    key: "assets",
    label: "Assets",
    href: "/assets",
    icon: Truck,
  },
  {
    type: "dropdown",
    key: "quality-assurance",
    label: "Quality Assurance",
    icon: ShieldAlert,
    children: [
      // A maintainer owns the annual inspections plus damage reports and repairs, but not the
      // inspections list; an account manager owns everything here except the annual inspections.
      // Without per-child roles the dropdown is all-or-nothing, and both would
      // be shown links that bounce them straight back out.
      // Dashboard & Analytics comes first: the maintenance figures of the whole fleet, for the
      // roles that read them (docs/specs/dashboard-analytics-02-access-shell.md D3, D29).
      {
        label: "Dashboard & Analytics",
        href: "/dashboard-analytics",
        roles: ["admin", "viewer", "maintainer"],
      },
      {
        label: "Damage Reports",
        href: "/damage-reports",
        roles: ["admin", "account_manager", "viewer", "maintainer"],
      },
      { label: "Inspections", href: "/inspections", roles: ["admin", "account_manager", "viewer"] },
      {
        label: "Annual Inspections",
        href: "/annual-inspections",
        roles: ["admin", "viewer", "maintainer"],
      },
      {
        label: "Repairs",
        href: "/repairs",
        roles: ["admin", "account_manager", "viewer", "maintainer"],
      },
    ],
  },
  {
    type: "button",
    key: "accountant",
    label: "Accountant",
    href: "/accountant",
    icon: Receipt,
  },
  {
    type: "button",
    key: "work-trackers",
    label: "Work Trackers",
    href: "/work-trackers",
    icon: ClipboardList,
  },
  {
    type: "dropdown",
    key: "scorecard",
    label: "Scorecard",
    icon: BarChart3,
    children: [
      { label: "Sales Scorecard", href: "/scorecard" },
      { label: "Driver Scorecard", href: "/driver-scorecard" },
      { label: "Driver Satisfaction", href: "/driver-satisfaction" },
    ],
  },
  {
    type: "button",
    key: "leaderboard",
    label: "Leaderboard",
    href: "/leaderboard",
    icon: Trophy,
  },
  {
    type: "button",
    key: "driver-calendar",
    label: "Driver Calendar",
    href: "/driver-calendar",
    icon: CalendarDays,
  },
  {
    type: "dropdown",
    key: "messages",
    label: "Messages",
    icon: MessageSquare,
    children: [
      { label: "Internal", href: "/messages/internal" },
      // The accountant uses the internal chat (docs/specs/accountant-quotes-11, D4) and is not
      // offered External, a placeholder: the roles that had the Messages item before them keep it.
      { label: "External", href: "/messages/external", roles: ["admin", "account_manager"] },
    ],
  },
  {
    type: "button",
    key: "companies-contacts",
    label: "Companies & Contacts",
    href: "/contacts",
    activePrefixes: ["/companies"],
    icon: BookUser,
  },
  // docs/specs/vendors-page.md D8: the Vendors page, right after Companies & Contacts. Every role
  // that opens it lists the key below; a developer does not.
  {
    type: "button",
    key: "vendors",
    label: "Vendors",
    href: "/vendors",
    icon: Store,
  },
  // Parts Inventory, right after Vendors and before Blocked Emails. Only the two roles that list
  // the key below (an administrator and a maintainer) see it; /parts-inventory is in nobody
  // else's allowedPaths either (accessConfig.ts).
  {
    type: "button",
    key: "parts-inventory",
    label: "Parts Inventory",
    href: "/parts-inventory",
    icon: Boxes,
  },
  {
    type: "button",
    key: "blocked-emails",
    label: "Blocked Emails",
    href: "/blocked-emails",
    icon: MailX,
  },
  {
    type: "section",
    key: "configuration",
    label: "Configuration",
    icon: Settings,
    children: [
      {
        type: "button",
        key: "zones",
        label: "Zone Manager",
        href: "/zones",
        icon: MapPinned,
        roles: ["admin"],
      },
      {
        type: "button",
        key: "inspection-questions",
        label: "Inspection Form",
        href: "/inspection-questions",
        icon: ClipboardCheck,
        roles: ["admin"],
      },
      {
        type: "button",
        key: "quickbooks",
        label: "QuickBooks",
        href: "/quickbooks",
        icon: QuickBooksIcon,
        roles: ["admin"],
      },
      {
        type: "button",
        key: "work-tracker-types",
        label: "Work Tracker Types",
        href: "/work-tracker-types",
        icon: Layers,
        roles: ["admin"],
      },
      {
        type: "button",
        key: "quote-types",
        label: "Quote Types",
        href: "/qbo-quote-types",
        icon: Tags,
        roles: ["admin", "accountant"],
      },
      {
        type: "button",
        key: "stripe-connections",
        label: "Stripe",
        href: "/stripe-connections",
        icon: CreditCard,
        roles: ["admin"],
      },
      {
        type: "button",
        key: "pricing-matrix",
        label: "Pricing Matrix",
        href: "/pricing-matrix",
        icon: DollarSign,
        roles: ["admin"],
      },
      {
        type: "button",
        key: "terms-and-conditions",
        label: "Terms & Conditions",
        href: "/terms-and-conditions",
        icon: ScrollText,
        roles: ["admin"],
      },
      {
        type: "button",
        key: "sales-offices",
        label: "Sales Offices",
        href: "/sales-offices",
        icon: Building2,
        roles: ["admin"],
      },
      {
        type: "button",
        key: "storage-locations",
        label: "Storage Locations",
        href: "/storage-locations",
        icon: Warehouse,
        roles: ["admin"],
      },
      // Last in Configuration. The one button here that a maintainer sees: it is the only thing
      // they have under Configuration, so they get the section with this single page.
      {
        type: "button",
        key: "maintenance-settings",
        label: "Maintenance Settings",
        href: "/maintenance-settings",
        icon: SlidersHorizontal,
        roles: ["admin", "maintainer"],
      },
    ],
  },
  {
    type: "section",
    key: "dev-tools",
    label: "Dev Tools",
    icon: Wrench,
    children: [
      {
        type: "button",
        key: "sync-health",
        label: "Sync Health",
        href: "/dev-tools/sync-health",
        icon: Activity,
      },
      {
        type: "button",
        key: "performance",
        label: "Performance",
        href: "/dev-tools/performance",
        icon: Gauge,
      },
      {
        type: "button",
        key: "stripe-checkout",
        label: "Stripe Checkout",
        href: "/dev-tools/stripe-checkout",
        icon: CreditCard,
      },
      {
        type: "button",
        key: "damage-photos",
        label: "Damage Photos",
        href: "/dev-tools/damage-photos",
        icon: ImageIcon,
      },
      {
        type: "button",
        key: "qbo-get-sales-tax",
        label: "QBO Sales Tax",
        href: "/dev-tools/qbo-get-sales-tax",
        icon: QuickBooksIcon,
      },
      {
        type: "button",
        key: "allowed-emails",
        label: "Allowed Emails",
        href: "/dev-tools/allowed-emails",
        icon: MailCheck,
      },
      {
        type: "button",
        key: "python-health",
        label: "Python Health",
        href: "/dev-tools/python-health",
        icon: Terminal,
      },
      {
        type: "button",
        key: "allo-sample",
        label: "Allô Sample",
        href: "/dev-tools/allo",
        icon: PhoneCall,
      },
      {
        type: "button",
        key: "allo-backfill",
        label: "Allô Backfill",
        href: "/dev-tools/allo-backfill",
        icon: DatabaseBackup,
      },
      {
        type: "button",
        key: "email-bodies-backfill",
        label: "Email Bodies Backfill",
        href: "/dev-tools/email-bodies-backfill",
        icon: DatabaseBackup,
      },
      {
        type: "button",
        key: "contact-emails-backfill",
        label: "Contact Emails Backfill",
        href: "/dev-tools/contact-emails-backfill",
        icon: DatabaseBackup,
      },
      {
        type: "button",
        key: "email-drafts-cleanup",
        label: "Email Drafts Cleanup",
        href: "/dev-tools/email-drafts-cleanup",
        icon: DatabaseBackup,
      },
    ],
  },
  {
    type: "section",
    key: "documentation",
    label: "Documentation",
    icon: BookText,
    children: [
      {
        type: "button",
        key: "permissions",
        label: "Role Permissions",
        href: "/permissions",
        icon: ShieldCheck,
      },
      {
        type: "button",
        key: "changelog",
        label: "What's New",
        href: "/changelog",
        icon: Sparkles,
      },
    ],
  },
];

const ROLE_SIDEBAR_KEYS: Record<WebRole, string[]> = {
  admin: [
    "dashboard",
    "quotes-bookings",
    "messages",
    "companies-contacts",
    "vendors",
    "parts-inventory",
    "blocked-emails",
    "sales-offices",
    "team",
    "assets",
    "quality-assurance",
    "accountant",
    "work-trackers",
    "scorecard",
    "leaderboard",
    "driver-calendar",
    "configuration",
    "documentation",
  ],
  account_manager: [
    "dashboard",
    "quotes-bookings",
    "messages",
    "companies-contacts",
    "vendors",
    "blocked-emails",
    "sales-offices",
    "team",
    "assets",
    "quality-assurance",
    "work-trackers",
    "scorecard",
    "leaderboard",
    "driver-calendar",
    "documentation",
  ],
  developer: ["roadmap", "messages", "dev-tools", "blocked-emails"],
  viewer: [
    "dashboard",
    "quotes-bookings",
    "messages",
    "vendors",
    "blocked-emails",
    "sales-offices",
    "team",
    "assets",
    "quality-assurance",
    "work-trackers",
    "scorecard",
    "leaderboard",
    "driver-calendar",
    "documentation",
  ],
  driver: [],
  // "configuration" holds only Maintenance Settings for them (its other buttons name admin).
  maintainer: [
    "dashboard",
    "messages",
    "quality-assurance",
    "documentation",
    "assets",
    "vendors",
    "parts-inventory",
    "blocked-emails",
    "configuration",
  ],
  // docs/specs/accountant-address-book.md: Companies & Contacts, after Messages (ALL_ITEMS sets the order).
  // docs/specs/accountant-team.md: Team, after Quotes & Bookings.
  // docs/specs/qbo-invoice-12a-quote-types-page.md: Configuration, which holds only Quote Types for them.
  accountant: [
    "quotes-bookings",
    "team",
    "accountant",
    "work-trackers",
    "messages",
    "companies-contacts",
    "vendors",
    "blocked-emails",
    "configuration",
    "documentation",
  ],
};

export function useSidebarItems(roles: WebRole[]): SidebarItemConfig[] {
  const keySet = new Set<string>();
  for (const role of roles) {
    for (const key of ROLE_SIDEBAR_KEYS[role]) {
      keySet.add(key);
    }
  }

  const visible = ALL_ITEMS.filter((item) => keySet.has(item.key));

  const mayBeSeen = (itemRoles: WebRole[] | undefined) =>
    !itemRoles || itemRoles.some((role) => roles.includes(role));

  return visible.flatMap((item): SidebarItemConfig[] => {
    if (item.type === "button") return [item];

    if (item.type === "section") {
      // Only a button can name its roles; a section's own children of another kind stay.
      const children = item.children.filter(
        (child) => child.type !== "button" || mayBeSeen(child.roles),
      );
      if (children.length === 0) return [];
      return [{ ...item, children }];
    }

    const children = item.children.filter((child) => mayBeSeen(child.roles));

    // A dropdown whose every child was filtered out is a menu that opens onto
    // nothing, so it does not belong in the sidebar at all.
    if (children.length === 0) return [];

    return [{ ...item, children }];
  });
}
