import type { Release } from "../types";

export const release: Release = {
  version: "1.44.1",
  releasedOn: "2026-12-15",
  title: "A tool for developers",
  blurb:
    "Nothing changes for you. Developers can look at an invoice exactly as QuickBooks sends it.",
  changes: [
    {
      slug: "invoice-view",
      title: "A developer-only view of a quote's QuickBooks invoice",
      area: "accounting",
      summary: "For looking into questions about an invoice.",
      big: true,
      details: `Nothing changes in the pages you use every day. This release adds a hidden address for the developers, so they can see an invoice exactly as QuickBooks sends it when they look into a question about an invoice.

- **No button or link anywhere in the app.** A developer opens the address with the quote's id, and it shows the quote's invoice and whether the app asked the QuickBooks test company or the real one. Nothing is written or changed.
- **Developers only.** An administrator without the developer role is refused, and so is everyone else.`,
    },
  ],
  permissions: `- **The invoice view:** developers only. Administrators, account managers, accountants, viewers and drivers have no new access.
- The full list is on the **Permissions** page.`,
};
