import type { Release } from "../types";

export const release: Release = {
  version: "1.41.0",
  releasedOn: "2026-12-08",
  title: "ROI by start date, in USD or CAD",
  blurb:
    "A booked quote now counts as revenue on the day it starts, paid or not. The ROI tab can also show Canadian dollars.",
  changes: [
    {
      slug: "revenue-by-start-date",
      title: "Revenue follows the start date",
      area: "accounting",
      summary: "Payments no longer change the numbers.",
      big: true,
      details: `On the **ROI** tab, revenue no longer depends on payments. Every booked quote is counted as if it will be paid in full, on the day it starts.

- **Revenue:** each bleacher of a booked quote (or one with **Unsigned Changes**) earns its whole price, without tax, on the quote's **start date**. A payment, a refund or an unpaid balance no longer changes the numbers.
- **Quotes that have not started yet count too.** A quote starting next month is already in the table when its start date falls inside the period, and **All time** includes it. Costs are unchanged: work trackers and repairs stay on their own days, and GPS still runs up to today.
- **Currency of a quote with no sales office** is now taken from the province of its address: a Canadian province is CAD, anything else is USD.
- **Click a bleacher's Revenue** and the list now shows the quotes, with their **Starts on** date, instead of payments. The total still matches the cell.`,
    },
    {
      slug: "usd-cad-switch",
      title: "USD / CAD switch on the ROI tab",
      area: "accounting",
      summary: "One fixed rate, so the numbers do not move.",
      big: true,
      details: `A **USD / CAD** switch next to the date controls shows every amount in US or Canadian dollars. USD is the default.

- **One fixed rate:** every amount is converted at 1 USD = 1.37 CAD, whatever the day, and a line under the dates says so. The tab no longer looks up daily exchange rates, so the numbers do not move from one day to the next. ROI and Margin are the same percentages in both currencies.
- **The choice stays in the page address**, so a link or a refresh opens the tab in the same currency.
- **Export to CSV** names the currency in the file: \`roi-2026-12-08-cad.csv\`.
- **Click a bleacher's Revenue or Costs:** the amounts and the total are in the chosen currency, and the Rate column is gone.`,
    },
  ],
  permissions: `- **ROI tab:** unchanged. Admins and accountants can open it, read-only. Nobody else sees the Accountant page.`,
};
