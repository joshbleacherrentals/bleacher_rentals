import type { Release } from "../types";

export const release: Release = {
  version: "1.3.0",
  releasedOn: "2026-08-20",
  title: "Driver pay, line by line",
  blurb:
    "A trip now lists every part of the driver's pay, and trips that are under way or finished can be corrected.",
  changes: [
    {
      slug: "pay-line-items",
      title: "See every part of a driver's pay on the trip",
      area: "work-trackers",
      summary: "Hauling, deadhead, setup, teardown and more, each on its own line.",
      big: true,
      details: `**Work Trackers →** open a trip **→ Line Items** tab. You can now itemize hauling,
deadhead, setup, teardown, maintenance, per diem and custom work with a quantity,
rate, description and total.

- **Hauling and deadhead calculate automatically** from the route and selected
  driver's rates.
- Checking **Setup Required** or **Teardown Required** on the **Details** tab adds
  the matching line; unchecking it removes that line.
- Set each driver's deadhead rate under **Team →** open the driver **→ Driver** tab
  **→ Manager Setup → Deadhead Rate**.`,
    },
    {
      slug: "fix-started-trips",
      title: "Fix trips without stopping the driver's progress",
      area: "work-trackers",
      summary: "Edit or move trips that are in progress, completed or cancelled.",
      big: true,
      details: `Account managers can now edit or move trips that are in progress, completed or
cancelled. Open the **work tracker modal** to correct the details, or drag the trip
on the **Dashboard schedule grid**. An in-progress trip keeps its current status,
and the assigned driver is notified when a change affects them.`,
    },
  ],
};
