import type { Release } from "../types";

export const release: Release = {
  version: "1.14.2",
  releasedOn: "2026-09-18",
  title: "Venues on the Dashboard's event form",
  blurb:
    "Opening an event from the Dashboard now shows its venue, and saving it no longer loses the venue or the lost reason.",
  changes: [
    {
      slug: "venue-fills-in",
      title: "Clicking an event fills in its venue",
      area: "dashboard",
      summary: "The same details, wherever you open the event from.",
      big: true,
      details: `**Dashboard → click an event on the grid.** The event form that opens now fills
in the event's Venue, the same way **View in Dashboard** on the quote page
always has. Before this fix, the Venue field came up empty, or sometimes still
showed the venue of the last event you had open.

Whether you click an event on the dashboard or use View in Dashboard from the
quote page, the form now opens with the same details. The **Created date**
(Details tab) now shows either way. Before, it came up blank when you opened the
event from the quote page.`,
    },
    {
      slug: "check-your-events",
      title: "Some events may have lost their venue or lost reason",
      area: "dashboard",
      summary: "What to check on events saved before this fix.",
      big: true,
      details: `Before this fix, saving an event you had opened by clicking it on the dashboard
could quietly change it:

- **Venue.** The event was unlinked from its venue, or linked to the venue of
  the last event you had open.
- **Lost reason.** On a lost event, the reason and note were wiped.

Events opened with View in Dashboard from the quote page were not affected. If
an event's venue or lost reason looks wrong, open it, set it again and save. It
will now stay.

Also: opening an event now closes any maintenance form you had open, so only
one form is open at a time.`,
    },
  ],
};
