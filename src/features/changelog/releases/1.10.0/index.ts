import type { Release } from "../types";

export const release: Release = {
  version: "1.10.0",
  releasedOn: "2026-09-04",
  title: "Exact tax and quantities for driver pay",
  blurb:
    "Quebec's tax rate and half units are no longer rounded. Quotes & Bookings also remembers your filters.",
  changes: [
    {
      slug: "quebec-tax",
      title: "Driver tax now supports Quebec's rate",
      area: "work-trackers",
      summary: "The rate takes decimals, so 14.975% stays 14.975%.",
      big: true,
      details: `**Manage Team → a driver → Driver section.** The tax rate field used to only
take whole percent, so Quebec's 14.975% got typed in and quietly stored as 14.
Every payout worked out from that driver's tax was short. The field now takes
decimals — type \`14.975\` and it stays \`14.975\`.`,
    },
    {
      slug: "decimal-quantities",
      title: "Work tracker quantities are no longer rounded",
      area: "work-trackers",
      summary: "Enter 2.5 hours as 2.5.",
      big: true,
      details: `**Work Trackers → a driver's week → Line Items tab.** A half day of setup or
2.5 hours of maintenance used to have to be rounded to a whole number before it
could be entered, so the pay for that line was off by up to half a unit's
worth. The quantity field now takes one decimal place, so \`2.5\` is \`2.5\`.`,
    },
    {
      slug: "currency-filter",
      title: "Filter the weekly driver list by currency",
      area: "work-trackers",
      summary: "Show only CAD or USD drivers.",
      details: `**Work Trackers → a week.** A new **Currency** dropdown next to "See All
Drivers" narrows the list to CAD or USD drivers only. "All Currencies" clears
it.`,
    },
    {
      slug: "remembers-filters",
      title: "Quotes & Bookings remembers your filters",
      area: "quotes",
      summary: "The back button brings your list back as you left it.",
      details: `**Quotes & Bookings.** Opening a quote and hitting the browser's back button
used to dump you back onto an empty, unfiltered list. Filters, the search box,
and Show Deleted now round-trip through the page's URL, so back restores the
list exactly as you left it — and the link itself can be copied or bookmarked
with those filters baked in.`,
    },
  ],
};
