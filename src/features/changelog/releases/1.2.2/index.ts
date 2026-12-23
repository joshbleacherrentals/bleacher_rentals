import type { Release } from "../types";

export const release: Release = {
  version: "1.2.2",
  releasedOn: "2026-08-18",
  title: "Easier dragging on the Dashboard",
  blurb: "A small work tracker on top of an event can now be picked up and moved reliably.",
  changes: [
    {
      slug: "move-work-trackers",
      title: "Work trackers are easier to move on the Dashboard",
      area: "dashboard",
      summary: "The event underneath no longer interrupts the drag.",
      big: true,
      details: `On the **Dashboard schedule grid**, a small work tracker displayed over an event
can now be picked up and moved reliably. The cursor no longer flickers between
the trip and the event, and the event no longer interrupts the drag.

This makes it easier for account managers to reschedule driver work without
opening each work tracker first.

| Before                                                                         | After                                                                           |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| [Watch the issue](https://www.loom.com/share/b3f17ddb2e3e47eca3e02e8337abaa6f) | [Watch it working](https://www.loom.com/share/8e03221a71a84d839857739006a8a338) |`,
    },
  ],
};
