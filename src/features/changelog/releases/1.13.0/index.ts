import type { Release } from "../types";

export const release: Release = {
  version: "1.13.0",
  releasedOn: "2026-09-15",
  title: "Venues, and why quotes are lost",
  blurb:
    "Venues can be saved and used again, with their event history. Marking a quote Lost now asks for the reason.",
  changes: [
    {
      slug: "venues",
      title: "Venues you can use again",
      area: "quotes",
      summary: "Save a venue once and pick it on any quote.",
      big: true,
      details: `**Quote form → Venue**, and **Contact form → Default Venue.** An event's
location can now be a named Venue (e.g. "Lincoln High School Stadium")
instead of just a typed-in address. Pick an existing venue, create a new
one, or edit one in place — and picking a contact with a default venue
fills the location in for you automatically, as long as nothing's been
picked yet.

Editing a venue updates it everywhere it's used and warns you how many
other events that touches; deleting one leaves every past event's address
exactly as it was, it just won't be pickable again. Saving a venue at an
address that already exists offers to use the existing one instead of
creating a duplicate.`,
    },
    {
      slug: "search-and-create",
      title: "Contact and Venue fields: search, create, and edit without leaving the field",
      area: "quotes",
      summary: "Search, add and edit contacts and venues in the field itself.",
      big: true,
      details: `**Quote form → Contact, Finance Contact, and Venue.** These fields now show
a card for whatever's picked (or "Select..." when nothing is), and clicking
it opens a search box right there — no separate page or full-screen picker.
Typing filters a list of matching contacts or venues, each with its own
edit pencil, and "+ Create New" sits at the bottom of the list. The same
field is now also used for **Work Trackers → Pickup/Dropoff POC**.`,
    },
    {
      slug: "event-history",
      title: "Clicking a contact or venue shows its full event history",
      area: "quotes",
      summary: "Every other event with that contact or venue.",
      details: `**Quote → Contract tab.** The Contact and Venue (when set) are now
clickable and open a sidesheet listing every other event tied to that
contact or venue — grouped into Past and Future, each row showing its
status and linking straight to that quote.`,
    },
    {
      slug: "lost-reason",
      title: "Marking a quote Lost asks for a reason",
      area: "quotes",
      summary: "So we can see why quotes are lost.",
      big: true,
      details: `**Quote Details** and the **dashboard event modal → Details tab.** Setting
status to Lost now asks why — Out of service area, Sold out, Size doesn't
work, Price too high, or Other (with a note) — and won't save without an
answer. This is what lets us finally report on _why_ quotes are lost
instead of just that they were. Quotes marked Lost before this release show
no reason rather than a guessed one.

The Contract Revenue field also leaves the dashboard Details tab — it's
calculated automatically from line items and tax in the quote flow, so a
hand-typed number there was silently overwriting that calculation.`,
    },
    {
      slug: "declined-trips",
      title: "Declined and abandoned trips show as a count",
      area: "work-trackers",
      summary: "A red count for trips a driver declined or abandoned.",
      details: `**Work Trackers sidebar.** A driver declining or abandoning a trip now
shows up as a red count badge in the sidebar, against the week it fell in,
and against that driver inside the week — so work that needs re-covering
doesn't quietly disappear back into the list. The count follows your own
zones, same as the rest of the sidebar.`,
    },
    {
      slug: "damage-strips",
      title: "Fixed: damage indicator strips showing the wrong dates",
      area: "dashboard",
      summary: "The colored strip now covers the right days.",
      details: `**Dashboard grid.** The colored strip marking a bleacher's damage window
sometimes started a day late, disappeared for damage reported before the
visible date range, or vanished the moment a repair was scheduled instead
of staying until the repair actually happened. All three are fixed.`,
    },
    {
      slug: "full-addresses",
      title: "Fixed: saved addresses only showing the street",
      area: "general",
      summary: "Street, city, state and ZIP show right away.",
      details: `Reopening a saved address — driver home address, company/contact billing
address, a work tracker's pickup/dropoff, a storage location, a sales
office, a maintenance event — used to show just the street until you
clicked in and re-selected it. Every one of these now shows the full
street, city, state, and zip right away.`,
    },
  ],
};
