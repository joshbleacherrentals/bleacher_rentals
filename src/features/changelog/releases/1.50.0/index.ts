import type { Release } from "../types";

export const release: Release = {
  version: "1.50.0",
  releasedOn: "2026-12-18",
  title: "Driver weeks in the Audit tab",
  blurb:
    "The Audit tab shows each driver's weeks with their bill numbers and totals, so you can match them to QuickBooks line by line.",
  changes: [
    {
      slug: "audit-weeks",
      title: "Audit tab: every driver's weeks, with the amounts to match QuickBooks",
      area: "accounting",
      summary: "Open a driver to see each week, its bill and whether it is paid.",
      big: true,
      details: `On the **Audit** tab of the **Accountant** page (accountants and admins), the **Pay** column is gone. In its place are two columns, **Trips Subtotal** and **Paid**, in the driver's own currency (USD or CAD), before tax.

- **Click a driver's row** and their weeks (Monday to Sunday) open right under it. Each week shows its **Bill #**, its **Subtotal**, its **Total** with the driver's tax, and whether it is **Paid** or **Not paid**. Open as many drivers as you like.
- **Click a week** and it opens on the **Work Trackers** page in a new tab, so the audit stays where you left it.
- **Whole weeks only.** If the dates you picked cut a week in half, the week is still counted in full, so its amount always matches the bill in QuickBooks. A week is listed when any of its seven days is inside the range.
- **The numbers add up.** Distance, Drive Time, Trips, Trips Subtotal and Paid on a driver's row are the sums of the weeks listed under that driver.
- **The drivers table opens sorted by Trips Subtotal**, the biggest first.
- **The driver's own page and Export to CSV follow the same whole weeks**, so what you download matches what you see on screen.

The tab is still read-only: nothing on it changes a work tracker or a payment. Marking a week **Paid** stays on the **Work Trackers** pages.`,
    },
  ],
  permissions: `- **The Audit tab:** the same people as before, administrators and accountants. No role gains or loses anything.
- The full list is on the **Permissions** page.`,
};
