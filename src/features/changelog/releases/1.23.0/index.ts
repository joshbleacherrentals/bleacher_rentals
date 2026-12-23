import type { Release } from "../types";

export const release: Release = {
  version: "1.23.0",
  releasedOn: "2026-11-12",
  title: "The Audit tab for drivers",
  blurb:
    "See each driver's distance, trips and pay for any period. The Collections invoice page is also finished.",
  changes: [
    {
      slug: "audit-tab",
      title: "A new Audit tab for drivers",
      area: "accounting",
      summary: "Distance, drive time, trips and pay for each driver.",
      big: true,
      details: `**Accountant page → Audit tab** (accountants and admins). It lists every driver, including ones who are no longer active, with their distance (km and miles), drive time, trips and pay in the driver's own currency (USD or CAD). Pick a range such as **This month**, or any From and To dates, click a column to sort, and search by name. The total pay sits under the **Pay** header and keeps USD and CAD apart.

Click a driver to see their work trackers for the same range, with a Paid or Not paid label on each, a page at a time. The range and the driver stay in the address, so you can bookmark or share the view.`,
    },
    {
      slug: "finished-invoice-page",
      title: "Collections: finishing the invoice page",
      area: "accounting",
      summary: "Lists for collections and deposits, and a fuller task history.",
      big: true,
      details: `**Accountant page → Collections tab.**

- **Collections / Deposits / All switch** above the list. **Previous Task**, **Next Task** and **Back to tasks** on the invoice page follow the list you chose.
- **Overdue rule for bookings with no payment schedule.** They are now overdue from the day the event starts. Before, they were overdue 7 days before it. Tasks that this change makes not overdue were closed.
- **Invoice page → Information tab → Task History:** a new **Finished at** column, and the old Date column is now **Due Date**. Tasks closed before this release have no Finished at. A closed task has a trash button; after you confirm, it is hidden from the history.
- **Invoice header:** an **Open Q/I** link, and a **Signed** or **Booked** line under the invoice. Booked shows when there is no signature.
- **Files:** click a file row to open it in a new tab. **Download** now downloads instead of opening the file.
- **Previous Task / Next Task** also appear as buttons beside the page, when the window is wide enough.
- The Accountant page's filter sidebar now starts closed.`,
    },
    {
      slug: "open-ar",
      title: "An Open AR button on quotes",
      area: "accounting",
      summary: "From the quote to its invoice page, for admins and accountants.",
      details: `**Quote card header.** Admins and accountants get an **Open AR** button that opens the booking's invoice page in a new tab. Account managers and viewers do not see it.`,
    },
    {
      slug: "quote-log",
      title: "The quote log records payments and files",
      area: "quotes",
      summary: "Who paid what, and which files came and went.",
      details: `**Quote → Log tab.** Recording a payment now adds a **Payment recorded** row with the amount, method and paid date. Uploading or deleting a file adds a **File uploaded** or **File deleted** row with the file name. The Files tab and the invoice page both record them.`,
    },
    {
      slug: "mark-as-lost-fix",
      title: "Fixed: the page froze after Mark as Lost",
      area: "quotes",
      summary: "The page keeps working after you close the window.",
      details: `**Quote → Mark as Lost.** After closing the Mark as Lost window, the page sometimes stopped responding to clicks. It now keeps working.`,
    },
  ],
};
