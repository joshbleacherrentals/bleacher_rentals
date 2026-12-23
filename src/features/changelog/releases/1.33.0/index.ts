import type { Release } from "../types";

export const release: Release = {
  version: "1.33.0",
  releasedOn: "2026-12-02",
  title: "What each bleacher earns",
  blurb:
    "A new ROI tab shows the revenue, costs and profit of every bleacher. Accountants can edit payment schedules and change a quote's status.",
  changes: [
    {
      slug: "roi-tab",
      title: "The ROI tab on the Accountant page",
      area: "accounting",
      summary: "Click a number to see what it is made of.",
      big: true,
      details: `A new **ROI** tab on the Accountant page, for accountants and admins, shows what each bleacher earns and what it costs.

- **One row per bleacher** with **Revenue, Costs, Profit, ROI and Margin**, all in US dollars. Pick the period with **This month** and the other presets, or any From and To dates. Click a column heading to sort. **Export to CSV** downloads the table as shown.
- **Revenue** is the money actually received in the period from booked quotes, shared over their bleachers. A half-paid booking is half earned, and tax is never revenue. A booking with no line items shares its contract amount, without tax, equally over its bleachers.
- **Costs** are the bleacher's completed work trackers, its repairs and its GPS ($120 a year for each bleacher with a tracker).
- **Click a bleacher's Revenue or Costs** to see what the number is made of: the payments and their bookings, or the work trackers with their drivers, the repairs with their vendors and the GPS days. The total there matches the cell.`,
    },
    {
      slug: "edit-schedule",
      title: "Accountants can edit the payment schedule",
      area: "accounting",
      summary: "From the Billing tab, first date included.",
      big: true,
      details: `- **Billing tab, Edit schedule:** admins and accountants can change a quote's whole payment schedule from its Billing tab, and every change is written to the Log. A quote with no schedule shows **Set up schedule**.
- **The first installment's date:** admins and accountants can move it to any date, in the Edit schedule window. Moving it cancels the client's signature, like any other change to the schedule: a booked quote becomes **Unsigned Changes** and the client signs again.`,
    },
    {
      slug: "accountants-status",
      title: "Accountants can change a quote's status",
      area: "quotes",
      summary: "From the status button on any quote.",
      details: `On the **Contract** tab of any quote, accountants now get the status button: pick another status, and **Lost** asks for the reason. The change is saved at once and written to the Log. Alerts that depend on the status refresh the next time someone on the team saves that quote.`,
    },
    {
      slug: "hst-number",
      title: "HST number on Canadian quotes",
      area: "quotes",
      summary: "On the PDF and the client's page, for quotes in CAD.",
      details: `- **Sales Offices, Add / Edit office:** a new optional **HST number** field (9 digits, 2 letters, 4 digits, for example 123456789RT0001).
- **The quote PDF and the client's quote page** print it under the office's phone, only when the quote is in CAD. A quote in USD never shows it.`,
    },
    {
      slug: "older-weeks-paid",
      title: "Older driver weeks are marked Paid",
      area: "accounting",
      summary: "Weeks up to November 22 were paid outside the app.",
      details: `Every driver's weekly pay up to and including the week of 16-22 November now shows as **Paid** on the Audit tab and the driver pages. Those weeks were paid outside the app and still looked unpaid. Their status (Ready for Payment, Bill Created) and QuickBooks bills are untouched, and the week of 23 November onwards stays as it was.`,
    },
  ],
  permissions: `- **ROI tab:** admins and accountants, read-only. Nobody else sees the Accountant page.
- **Payment schedule:** admins and accountants edit it on the Billing tab and set the first date. Account managers still edit it on the quotes they can edit, but cannot set the first date. Viewers only read it.
- **Quote status:** accountants and admins change any quote's status; account managers only their own quotes, as before.
- **Repairs:** accountants still have no Repairs page. The ROI tab only reads the repairs to work out costs.`,
};
