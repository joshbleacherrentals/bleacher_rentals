import type { Release } from "../types";

export const release: Release = {
  version: "1.18.0",
  releasedOn: "2026-10-13",
  title: "QuickBooks bills on the right driver",
  blurb:
    "A bill can no longer be marked on a different driver after you filter the list. A venue's address can be copied in one click.",
  changes: [
    {
      slug: "right-driver",
      title: "Bills could land on the wrong driver",
      area: "accounting",
      summary: "What went wrong, and how to repair a bill it happened to.",
      big: true,
      details: `**Work Trackers → a week's driver list → driver's status button → Create
QuickBooks Bill.** If you had filtered the list first (the **Currency** filter,
or **See All Drivers** / **See My Drivers Only**), the bill could be created for
the driver you clicked but marked **Bill Created** on a different driver, whose
bill then wouldn't open. The list now keeps each driver's payment window with
that driver, and a bill is refused if it doesn't belong to the driver and week
it was started from.

⚠️ **If this already happened to you,** the bill is in QuickBooks but the wrong
driver shows **Bill Created**. Delete that bill in QuickBooks, open the wrong
driver's window and press **Mark as Draft**, then create the bill again from the
right driver. Skip the delete and you'll end up with two bills.`,
    },
    {
      slug: "copy-address",
      title: "Copy a venue's address in one click",
      area: "quotes",
      summary: "One line, ready to paste into a map.",
      details: `**Quote → Contract tab → Venue.** A copy icon in the top-right corner of the
venue card puts the address on your clipboard as one line (street, city, state
or province, postal code), ready to paste into a map or an email. It shows
**Copied!** with a check mark for a moment. Clicking the card itself still opens
the venue's event history, as before.`,
    },
    {
      slug: "event-type",
      title: "The event type on the Contract tab",
      area: "quotes",
      summary: "A new line under the event's name.",
      details: `**Quote → Contract tab → under Event Name.** A new **Event Type** line shows
the quote's type, so you no longer have to open the edit form to find it. It
reads **Not set** when none was chosen, and still shows the name of a type that
has since been retired. Accountants see it too, and still can't change event
types.`,
    },
    {
      slug: "smaller-changes",
      title: "Smaller changes",
      area: "general",
      summary: "A page for developers.",
      details: `- **Developers: Dev Tools → Performance.** A new page with how long the app takes
  to start, connect, sync and read its local data in real sessions, with filters
  for period, environment and version. Developers only, and listed on the
  **Permissions** page.`,
    },
  ],
};
