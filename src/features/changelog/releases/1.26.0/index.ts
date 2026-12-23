import type { Release } from "../types";

export const release: Release = {
  version: "1.26.0",
  releasedOn: "2026-11-17",
  title: "Ask Claude about our data",
  blurb:
    "Connect Claude and ask about our data in plain English. Collections also shows when each event starts.",
  changes: [
    {
      slug: "collections-start-date",
      title: "Collections: see when the event starts",
      area: "accounting",
      summary: "A new column you can sort by.",
      details: `**Accountant page → Collections tab.** A new **Start Date** column sits between Next Follow Up and Payment Overdue, so you can tell at a glance how soon the event is. Click the header to sort earliest or latest first. Events with no start date show N/A and stay at the bottom either way.

- **Previous Task / Next Task** on a collection task follow the same order as the list, so they respect the sort you picked.
- **Export to CSV** includes the new column.`,
    },
    {
      slug: "office-phone",
      title: "The sales office's phone on the PDF",
      area: "quotes",
      summary: "Under the office's address, at the top of the quote.",
      details: `**Sales Offices → Add Office / Edit Office → Phone (admins).** A new optional **Phone** field. When it is filled, the number prints under the office's address at the top of the quote PDF: "P:" on an English quote, "T :" on a French one. The online version of the quote already showed it, and offices that already have a phone on file now show it on the PDF too. An office with no phone looks the same as before.`,
    },
    {
      slug: "ask-claude",
      title: "Ask Claude about our data",
      area: "general",
      summary: "Plain questions, read-only answers.",
      big: true,
      details: `**Claude → Settings → Connectors → Add custom connector.** Add the connector with the address your administrator gives you and sign in with your usual login. Then ask Claude about our data in plain English, for example "How many bookings were signed last month?".

- **Read-only:** Claude can look at the data but cannot change anything.
- **Who:** every account that is not deactivated, drivers included. Everyone sees the same data: it is not limited to your own bookings. The one exception is the QuickBooks connection, which Claude cannot read.
- **Logged:** every question is recorded, with who asked and what was looked up.
- The Permissions page lists it as **Ask Claude About Our Data**.`,
    },
  ],
};
