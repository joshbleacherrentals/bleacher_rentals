import { describe, it, expect } from "vitest";
import { useSidebarItems } from "./useSidebarItems";

describe("useSidebarItems", () => {
  // ═══ Admin ═══

  it("admin sees all sidebar items including configuration", () => {
    const items = useSidebarItems(["admin"]);
    const keys = items.map((i) => i.key);
    expect(keys).toContain("dashboard");
    expect(keys).toContain("quotes-bookings");
    expect(keys).toContain("team");
    expect(keys).toContain("assets");
    expect(keys).toContain("quality-assurance");
    expect(keys).toContain("accountant");
    expect(keys).toContain("work-trackers");
    expect(keys).toContain("scorecard");
    expect(keys).toContain("leaderboard");
    expect(keys).toContain("driver-calendar");
    expect(keys).toContain("configuration");
  });

  it("every web role finds Blocked Emails as its own button, straight after Companies & Contacts", () => {
    for (const role of [
      "admin",
      "account_manager",
      "viewer",
      "accountant",
      "maintainer",
      "developer",
    ] as const) {
      const items = useSidebarItems([role]);
      expect(items).toContainEqual(
        expect.objectContaining({ key: "blocked-emails", href: "/blocked-emails" }),
      );
    }
    // Vendors sits between them (docs/specs/vendors-page.md D8), so Blocked Emails follows Vendors,
    // except for the two roles that have Parts Inventory, which sits between Vendors and Blocked
    // Emails.
    for (const role of ["account_manager", "viewer", "accountant"] as const) {
      const keys = useSidebarItems([role]).map((i) => i.key);
      expect(keys.indexOf("blocked-emails"), role).toBe(keys.indexOf("vendors") + 1);
    }
    for (const role of ["admin", "maintainer"] as const) {
      const keys = useSidebarItems([role]).map((i) => i.key);
      expect(keys.indexOf("blocked-emails"), role).toBe(keys.indexOf("parts-inventory") + 1);
    }
  });

  // ═══ Parts Inventory (administrator and maintainer only) ═══

  it("an administrator and a maintainer find Parts Inventory as a top-level button", () => {
    for (const role of ["admin", "maintainer"] as const) {
      expect(useSidebarItems([role]), role).toContainEqual(
        expect.objectContaining({
          type: "button",
          key: "parts-inventory",
          label: "Parts Inventory",
          href: "/parts-inventory",
        }),
      );
    }
  });

  it("Parts Inventory comes right after Vendors and right before Blocked Emails", () => {
    for (const role of ["admin", "maintainer"] as const) {
      const keys = useSidebarItems([role]).map((i) => i.key);
      expect(keys.indexOf("parts-inventory"), role).toBe(keys.indexOf("vendors") + 1);
      expect(keys.indexOf("parts-inventory"), role).toBe(keys.indexOf("blocked-emails") - 1);
    }
  });

  it("no other role sees Parts Inventory, anywhere in the sidebar", () => {
    for (const role of [
      "account_manager",
      "viewer",
      "accountant",
      "developer",
      "driver",
    ] as const) {
      expect(JSON.stringify(useSidebarItems([role])), role).not.toContain("/parts-inventory");
    }
  });

  it("someone who is a maintainer on top of another role sees Parts Inventory", () => {
    expect(useSidebarItems(["account_manager", "maintainer"]).map((i) => i.key)).toContain(
      "parts-inventory",
    );
    expect(useSidebarItems(["accountant", "viewer"]).map((i) => i.key)).not.toContain(
      "parts-inventory",
    );
  });

  // ═══ Vendors (docs/specs/vendors-page.md D4, D8) ═══

  it("every role but the developer and the driver finds Vendors as a top-level button", () => {
    for (const role of [
      "admin",
      "account_manager",
      "viewer",
      "maintainer",
      "accountant",
    ] as const) {
      expect(useSidebarItems([role]), role).toContainEqual(
        expect.objectContaining({
          type: "button",
          key: "vendors",
          label: "Vendors",
          href: "/vendors",
        }),
      );
    }
  });

  it("a developer or a driver does not see Vendors", () => {
    for (const role of ["developer", "driver"] as const) {
      expect(
        useSidebarItems([role]).map((i) => i.key),
        role,
      ).not.toContain("vendors");
    }
  });

  it("a developer who is also an accountant sees Vendors", () => {
    expect(useSidebarItems(["developer", "accountant"]).map((i) => i.key)).toContain("vendors");
  });

  it("Vendors comes right after Companies & Contacts", () => {
    for (const role of ["admin", "account_manager", "accountant"] as const) {
      const keys = useSidebarItems([role]).map((i) => i.key);
      expect(keys.indexOf("vendors"), role).toBe(keys.indexOf("companies-contacts") + 1);
    }
  });

  it("no one else gets the configuration section (a maintainer does, but only for Maintenance Settings)", () => {
    for (const role of ["account_manager", "viewer"] as const) {
      expect(useSidebarItems([role]).map((i) => i.key)).not.toContain("configuration");
    }
  });

  it("admin lists Accountant immediately before Work Trackers", () => {
    const keys = useSidebarItems(["admin"]).map((i) => i.key);
    expect(keys.indexOf("accountant")).toBe(keys.indexOf("work-trackers") - 1);
  });

  it("nobody sees Auto Work Trackers: it lives in Work Trackers' tabs now", () => {
    for (const role of [
      "admin",
      "account_manager",
      "viewer",
      "developer",
      "maintainer",
      "accountant",
    ] as const) {
      expect(
        useSidebarItems([role]).map((i) => i.key),
        role,
      ).not.toContain("auto-work-trackers");
    }
  });

  it("nobody sees Schedule Validator: its checks live in Auto Work Trackers", () => {
    for (const role of [
      "admin",
      "account_manager",
      "viewer",
      "developer",
      "maintainer",
      "accountant",
    ] as const) {
      expect(
        useSidebarItems([role]).map((i) => i.key),
        role,
      ).not.toContain("schedule-validator");
    }
  });

  // ═══ Viewer ═══

  it("viewer sees team page", () => {
    const items = useSidebarItems(["viewer"]);
    const keys = items.map((i) => i.key);
    expect(keys).toContain("team");
  });

  it("viewer sees dashboard, quotes, assets, work-trackers", () => {
    const items = useSidebarItems(["viewer"]);
    const keys = items.map((i) => i.key);
    expect(keys).toContain("dashboard");
    expect(keys).toContain("quotes-bookings");
    expect(keys).toContain("assets");
    expect(keys).toContain("work-trackers");
  });

  it("viewer does NOT see configuration", () => {
    const items = useSidebarItems(["viewer"]);
    const keys = items.map((i) => i.key);
    expect(keys).not.toContain("configuration");
  });

  it("viewer sees scorecard and leaderboard", () => {
    const items = useSidebarItems(["viewer"]);
    const keys = items.map((i) => i.key);
    expect(keys).toContain("scorecard");
    expect(keys).toContain("leaderboard");
  });

  // ═══ Account Manager ═══

  it("account_manager sees admin items minus configuration, the Accountant page and Parts Inventory", () => {
    const adminItems = useSidebarItems(["admin"]);
    const amItems = useSidebarItems(["account_manager"]);
    // Parts Inventory is for an administrator and a maintainer only.
    const adminOnly = ["configuration", "accountant", "parts-inventory"];
    expect(amItems.map((i) => i.key)).toEqual(
      adminItems.filter((i) => !adminOnly.includes(i.key)).map((i) => i.key),
    );
  });

  // ═══ Driver ═══

  it("driver sees no sidebar items", () => {
    const items = useSidebarItems(["driver"]);
    expect(items).toEqual([]);
  });

  // ═══ Multiple roles ═══

  it("viewer + admin merges to show everything (union)", () => {
    const items = useSidebarItems(["viewer", "admin"]);
    const keys = items.map((i) => i.key);
    expect(keys).toContain("configuration");
    expect(keys).toContain("team");
  });

  // ═══ Empty roles ═══

  it("empty roles array returns no items", () => {
    const items = useSidebarItems([]);
    expect(items).toEqual([]);
  });

  // ═══ Maintainer ═══

  it("maintainer sees Annual Inspections, Damage Reports and Repairs under Quality Assurance — not the inspections list", () => {
    const items = useSidebarItems(["maintainer"]);
    const qa = items.find((i) => i.key === "quality-assurance");
    expect(qa).toBeDefined();
    expect(qa!.type).toBe("dropdown");
    const children = (qa as Extract<typeof qa, { type: "dropdown" }>).children;
    expect(children.map((c) => c.href)).toEqual([
      "/dashboard-analytics",
      "/damage-reports",
      "/annual-inspections",
      "/repairs",
    ]);
  });

  it("maintainer sees the dashboard and assets — but no work trackers or quotes", () => {
    const keys = useSidebarItems(["maintainer"]).map((i) => i.key);
    expect(keys).toContain("dashboard");
    expect(keys).not.toContain("work-trackers");
    expect(keys).not.toContain("quotes-bookings");
    // Assets stays: a maintainer opens a bleacher to reach its inspection history.
    expect(keys).toContain("assets");
  });

  it("account_manager no longer sees Annual Inspections, but keeps the rest of Quality Assurance", () => {
    const items = useSidebarItems(["account_manager"]);
    const qa = items.find((i) => i.key === "quality-assurance");
    const children = (qa as Extract<typeof qa, { type: "dropdown" }>).children;
    expect(children.map((c) => c.href)).toEqual(["/damage-reports", "/inspections", "/repairs"]);
  });

  it("admin and viewer still see every Quality Assurance child", () => {
    for (const role of ["admin", "viewer"] as const) {
      const qa = useSidebarItems([role]).find((i) => i.key === "quality-assurance");
      const children = (qa as Extract<typeof qa, { type: "dropdown" }>).children;
      expect(children.map((c) => c.href)).toEqual([
        "/dashboard-analytics",
        "/damage-reports",
        "/inspections",
        "/annual-inspections",
        "/repairs",
      ]);
    }
  });

  it("an account manager who is also a maintainer gets the union of the children", () => {
    const qa = useSidebarItems(["account_manager", "maintainer"]).find(
      (i) => i.key === "quality-assurance",
    );
    const children = (qa as Extract<typeof qa, { type: "dropdown" }>).children;
    expect(children.map((c) => c.href)).toEqual([
      "/dashboard-analytics",
      "/damage-reports",
      "/inspections",
      "/annual-inspections",
      "/repairs",
    ]);
  });

  // ═══ Dashboard & Analytics (docs/specs/dashboard-analytics-02-access-shell.md §2.3, D3, D29) ═══

  const qualityAssuranceChildren = (roles: Parameters<typeof useSidebarItems>[0]) => {
    const qa = useSidebarItems(roles).find((i) => i.key === "quality-assurance");
    if (!qa || qa.type !== "dropdown") return undefined;
    return qa.children;
  };

  it("the first child of Quality Assurance is Dashboard & Analytics for an administrator, a viewer and a maintainer", () => {
    for (const role of ["admin", "viewer", "maintainer"] as const) {
      const first = qualityAssuranceChildren([role])![0];
      expect(first, role).toEqual({
        label: "Dashboard & Analytics",
        href: "/dashboard-analytics",
        roles: ["admin", "viewer", "maintainer"],
      });
    }
  });

  it("an account manager's Quality Assurance does not contain Dashboard & Analytics", () => {
    const children = qualityAssuranceChildren(["account_manager"])!;
    expect(children.map((c) => c.label)).not.toContain("Dashboard & Analytics");
    expect(children.map((c) => c.href)).not.toContain("/dashboard-analytics");
  });

  it("an administrator's Quality Assurance reads: Dashboard & Analytics, Damage Reports, Inspections, Annual Inspections, Repairs", () => {
    expect(qualityAssuranceChildren(["admin"])!.map((c) => c.label)).toEqual([
      "Dashboard & Analytics",
      "Damage Reports",
      "Inspections",
      "Annual Inspections",
      "Repairs",
    ]);
  });

  it("no other role is offered Dashboard & Analytics, and no other part of the sidebar has it", () => {
    for (const role of ["developer", "accountant", "driver"] as const) {
      expect(JSON.stringify(useSidebarItems([role])), role).not.toContain("/dashboard-analytics");
    }
    const keys = useSidebarItems(["admin"]).map((i) => i.key);
    expect(keys).not.toContain("dashboard-analytics");
  });

  // ═══ Accountant (Stage 2: Work Trackers) ═══

  it("accountant sees Quotes & Bookings, Team, Accountant, Work Trackers, Messages, Companies & Contacts, Vendors, Blocked Emails, the Configuration section and the Documentation section, nothing else", () => {
    const items = useSidebarItems(["accountant"]);
    expect(items.map((i) => i.key)).toEqual([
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
    ]);

    const quotes = items[0];
    expect(quotes.type).toBe("button");
    expect("label" in quotes && quotes.label).toBe("Quotes & Bookings");
    expect("href" in quotes && quotes.href).toBe("/quotes-bookings");

    // docs/specs/accountant-team.md §6: Team, where ALL_ITEMS puts it — after Quotes & Bookings.
    const team = items[1];
    expect(team.type).toBe("button");
    expect("label" in team && team.label).toBe("Team");
    expect("href" in team && team.href).toBe("/team");

    const accountantPage = items[2];
    expect(accountantPage.type).toBe("button");
    expect("label" in accountantPage && accountantPage.label).toBe("Accountant");
    expect("href" in accountantPage && accountantPage.href).toBe("/accountant");

    const workTrackers = items[3];
    expect(workTrackers.type).toBe("button");
    expect("href" in workTrackers && workTrackers.href).toBe("/work-trackers");

    // docs/specs/accountant-quotes-11-accountant-internal-chat.md §4: Messages, with Internal only.
    const messages = items[4];
    expect(messages.type).toBe("dropdown");
    expect("label" in messages && messages.label).toBe("Messages");

    // docs/specs/accountant-address-book.md §4: Companies & Contacts, after Messages.
    const companiesContacts = items[5];
    expect(companiesContacts.type).toBe("button");
    expect("label" in companiesContacts && companiesContacts.label).toBe("Companies & Contacts");
    // Two pages (/contacts, /companies); the button opens the first and stays lit on both.
    expect("href" in companiesContacts && companiesContacts.href).toBe("/contacts");
    expect("activePrefixes" in companiesContacts && companiesContacts.activePrefixes).toEqual([
      "/companies",
    ]);

    // docs/specs/vendors-page.md D8: Vendors, right after Companies & Contacts.
    const vendors = items[6];
    expect(vendors.type).toBe("button");
    expect("label" in vendors && vendors.label).toBe("Vendors");
    expect("href" in vendors && vendors.href).toBe("/vendors");

    // docs/specs/qbo-invoice-12a-quote-types-page.md §4: Configuration, with Quote Types only.
    const configuration = items[8];
    expect(configuration.type).toBe("section");

    const docs = items[9];
    expect(docs.type).toBe("section");
    const hrefs = (docs as Extract<typeof docs, { type: "section" }>).children.map((c) =>
      "href" in c ? c.href : "",
    );
    expect(hrefs).toEqual(["/permissions", "/changelog"]);
  });

  // ═══ Configuration: Quote Types (docs/specs/qbo-invoice-12a-quote-types-page.md) ═══

  const configurationChildren = (roles: Parameters<typeof useSidebarItems>[0]) => {
    const item = useSidebarItems(roles).find((i) => i.key === "configuration");
    if (!item || item.type !== "section") return undefined;
    return item.children.map((c) => ({
      key: c.key,
      label: c.label,
      href: "href" in c ? c.href : "",
    }));
  };

  it("accountant's Configuration section holds Quote Types and nothing else", () => {
    expect(configurationChildren(["accountant"])).toEqual([
      { key: "quote-types", label: "Quote Types", href: "/qbo-quote-types" },
    ]);
  });

  it("admin's Configuration section keeps every earlier page and adds Quote Types after Work Tracker Types", () => {
    const keys = configurationChildren(["admin"])!.map((c) => c.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "zones",
        "inspection-questions",
        "quickbooks",
        "work-tracker-types",
        "stripe-connections",
        "pricing-matrix",
        "terms-and-conditions",
        "sales-offices",
      ]),
    );
    expect(keys.indexOf("quote-types")).toBe(keys.indexOf("work-tracker-types") + 1);
  });

  it("a user who is both admin and accountant sees what the admin sees", () => {
    expect(configurationChildren(["admin", "accountant"])).toEqual(
      configurationChildren(["admin"]),
    );
  });

  it("account manager, viewer, developer and driver have no Configuration section", () => {
    for (const role of ["account_manager", "viewer", "developer", "driver"] as const) {
      expect(configurationChildren([role]), role).toBeUndefined();
    }
  });

  it("every button of the Configuration section says which roles see it (a new one without roles would appear for the accountant)", () => {
    const item = useSidebarItems(["admin"]).find((i) => i.key === "configuration");
    const children = (item as Extract<typeof item, { type: "section" }>).children;
    for (const child of children) {
      expect(child.type, child.key).toBe("button");
      expect("roles" in child && child.roles, child.key).toEqual(expect.any(Array));
    }
  });

  it("only Quote Types is offered to the accountant, and only Maintenance Settings to the maintainer: every other Configuration button is admin-only", () => {
    const item = useSidebarItems(["admin"]).find((i) => i.key === "configuration");
    const children = (item as Extract<typeof item, { type: "section" }>).children;
    const expected: Record<string, string[]> = {
      "quote-types": ["admin", "accountant"],
      "maintenance-settings": ["admin", "maintainer"],
    };
    for (const child of children) {
      const roles = "roles" in child ? child.roles : undefined;
      expect(roles, child.key).toEqual(expected[child.key] ?? ["admin"]);
    }
  });

  // ═══ Configuration: Maintenance Settings (admin and maintainer) ═══

  it("admin's Configuration section ends with Maintenance Settings, after Storage Locations", () => {
    const children = configurationChildren(["admin"])!;
    expect(children[children.length - 1]).toEqual({
      key: "maintenance-settings",
      label: "Maintenance Settings",
      href: "/maintenance-settings",
    });
    const keys = children.map((c) => c.key);
    expect(keys.indexOf("maintenance-settings")).toBe(keys.indexOf("storage-locations") + 1);
  });

  it("a maintainer's Configuration section holds Maintenance Settings and nothing else", () => {
    expect(configurationChildren(["maintainer"])).toEqual([
      { key: "maintenance-settings", label: "Maintenance Settings", href: "/maintenance-settings" },
    ]);
  });

  it("a maintainer sees Configuration after Blocked Emails and before Documentation", () => {
    const keys = useSidebarItems(["maintainer"]).map((i) => i.key);
    expect(keys.indexOf("configuration")).toBeGreaterThan(keys.indexOf("blocked-emails"));
    expect(keys.indexOf("configuration")).toBe(keys.indexOf("documentation") - 1);
  });

  it("an accountant, an account manager and a viewer are not offered Maintenance Settings", () => {
    for (const role of ["accountant", "account_manager", "viewer", "developer"] as const) {
      const hrefs = (configurationChildren([role]) ?? []).map((c) => c.href);
      expect(hrefs, role).not.toContain("/maintenance-settings");
    }
  });

  it("an accountant who is also a maintainer sees Quote Types and Maintenance Settings", () => {
    expect(configurationChildren(["accountant", "maintainer"])!.map((c) => c.key)).toEqual([
      "quote-types",
      "maintenance-settings",
    ]);
  });

  // docs/specs/accountant-quotes-11-accountant-internal-chat.md §4 and D4: the accountant gets the
  // Internal conversations only; /messages/external stays reachable by URL (a placeholder) but the
  // sidebar does not offer it to them.
  const messagesChildren = (roles: Parameters<typeof useSidebarItems>[0]) => {
    const item = useSidebarItems(roles).find((i) => i.key === "messages");
    if (!item || item.type !== "dropdown") return undefined;
    return item.children.map((c) => c.label);
  };

  it("accountant's Messages offers Internal and not External", () => {
    expect(messagesChildren(["accountant"])).toEqual(["Internal"]);
  });

  it("admin and account manager still see both Internal and External", () => {
    expect(messagesChildren(["admin"])).toEqual(["Internal", "External"]);
    expect(messagesChildren(["account_manager"])).toEqual(["Internal", "External"]);
  });

  it("an account manager who is also an accountant still sees both", () => {
    expect(messagesChildren(["account_manager", "accountant"])).toEqual(["Internal", "External"]);
  });

  // docs/specs/conversations-01-internal-chat.md D1
  it("viewer and maintainer get Messages with Internal only", () => {
    for (const role of ["viewer", "maintainer"] as const) {
      expect(messagesChildren([role]), role).toEqual(["Internal"]);
    }
  });

  it("developer has Messages → Internal only, for the backlog chat (conversations-01 §10)", () => {
    expect(messagesChildren(["developer"])).toEqual(["Internal"]);
  });

  it("driver has no Messages yet", () => {
    expect(messagesChildren(["driver"])).toBeUndefined();
  });

  it("accountant sees no Quality Assurance dropdown — it would open onto nothing", () => {
    const keys = useSidebarItems(["accountant"]).map((i) => i.key);
    expect(keys).not.toContain("quality-assurance");
  });

  it("an account manager who is also an accountant sees what an account manager sees, plus Accountant and Configuration", () => {
    const keys = useSidebarItems(["account_manager", "accountant"]).map((i) => i.key);
    const amKeys = useSidebarItems(["account_manager"]).map((i) => i.key);
    expect(keys).toEqual(
      amKeys.flatMap((key) => {
        if (key === "work-trackers") return ["accountant", key];
        if (key === "documentation") return ["configuration", key];
        return [key];
      }),
    );
  });

  it("account manager and viewer do not see Accountant", () => {
    for (const role of [
      "account_manager",
      "viewer",
      "maintainer",
      "developer",
      "driver",
    ] as const) {
      expect(
        useSidebarItems([role]).map((i) => i.key),
        role,
      ).not.toContain("accountant");
    }
  });

  // ═══ Dev Tools ═══

  const devToolsHrefs = (roles: Parameters<typeof useSidebarItems>[0]) => {
    const section = useSidebarItems(roles).find((i) => i.key === "dev-tools");
    if (!section || section.type !== "section") return undefined;
    return section.children.map((c) => ("href" in c ? c.href : ""));
  };

  it("developer sees a Dev Tools section with every /dev-tools page", () => {
    expect(devToolsHrefs(["developer"])).toEqual([
      "/dev-tools/sync-health",
      "/dev-tools/performance",
      "/dev-tools/stripe-checkout",
      "/dev-tools/damage-photos",
      "/dev-tools/qbo-get-sales-tax",
      "/dev-tools/allowed-emails",
      "/dev-tools/python-health",
      "/dev-tools/allo",
      "/dev-tools/allo-backfill",
      "/dev-tools/email-bodies-backfill",
      "/dev-tools/contact-emails-backfill",
      "/dev-tools/email-drafts-cleanup",
    ]);
  });

  it("Sync Health is no longer a standalone sidebar item", () => {
    const keys = useSidebarItems(["developer"]).map((i) => i.key);
    expect(keys).not.toContain("sync-health");
  });

  it.each(["admin", "account_manager", "viewer", "maintainer", "accountant", "driver"] as const)(
    "%s without the developer role does not see Dev Tools",
    (role) => {
      expect(devToolsHrefs([role])).toBeUndefined();
    },
  );
});
