import type { Release } from "../types";

export const release: Release = {
  version: "1.45.4",
  releasedOn: "2026-12-16",
  title: "Saved trips keep their numbers",
  blurb: "Opening a saved work tracker no longer recalculates its route and pay.",
  changes: [
    {
      slug: "keeps-route-and-pay",
      title: "Reopening a saved work tracker keeps its route and pay",
      area: "work-trackers",
      summary: "Only a change to the trip or the driver does.",
      big: true,
      details: `Opening a saved work tracker looked up the route again and recalculated the **Hauling** and **Deadhead** amounts, so a tracker could show different numbers from the ones it was saved with.

- The **work tracker** modal now shows the saved distance and drive time while the pickup and dropoff are unchanged. It only looks up the route again when you change one of them.
- The automatic **Hauling** and **Deadhead** amounts stay as saved. They are recalculated only when you change the trip (pickup or dropoff) or the driver. A later change to a driver's rates does not rewrite trackers that are already saved.`,
    },
  ],
};
