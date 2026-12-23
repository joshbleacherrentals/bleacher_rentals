import type { Release } from "../types";

export const release: Release = {
  version: "1.45.1",
  releasedOn: "2026-12-16",
  title: "No more grey events",
  blurb: "Booked events that showed as a grey bar on the Dashboard get their own color.",
  changes: [
    {
      slug: "event-colors",
      title: "Events no longer stay solid grey on the dashboard",
      area: "dashboard",
      summary: "New quotes get a color when they are saved.",
      big: true,
      details: `Some booked events showed as a plain grey bar on the **Dashboard** instead of their own colour, because they had never been given one: the event window picked a colour to show you, but never saved it.

- **New quotes** created from **Quotes & Bookings** now get their colour when they are saved, so they show in colour once booked.
- **Events that are grey today** get their colour the first time someone who can edit them (an administrator, or an account manager allowed to change that event) opens them from the dashboard. The colour is saved then, and the bar stops being grey. Opening one as a viewer shows the colour but does not save it.`,
    },
  ],
};
