import type { Release } from "../types";

export const release: Release = {
  version: "1.22.1",
  releasedOn: "2026-11-06",
  title: "Edited bookings stay solid on the Dashboard",
  blurb: "A signed quote that was edited afterwards keeps the look of a booked event.",
  changes: [
    {
      slug: "unsigned-changes",
      title: "Unsigned Changes events look like booked ones",
      area: "dashboard",
      summary: "It keeps its place until the client signs again.",
      big: true,
      details: `**Dashboard.** An event that has gone to **Unsigned Changes** (a signed quote that was edited afterwards) used to be drawn like an unsent quote. It now looks the same as a booked event, with the solid fill, so it keeps its place on the dashboard until the client signs again.`,
    },
  ],
};
