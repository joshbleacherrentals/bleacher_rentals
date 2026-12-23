import type { Release } from "../types";

export const release: Release = {
  version: "1.5.0",
  releasedOn: "2026-08-21",
  title: "Setup and teardown pay for each driver",
  blurb: "Each driver has their own setup and teardown pay, and trips use it on their own.",
  changes: [
    {
      slug: "setup-teardown-pay",
      title: "Setup and teardown pay follows each driver",
      area: "work-trackers",
      summary: "Set once on the driver, used on every trip.",
      big: true,
      details: `**Team →** open a driver **→ Driver tab → Manager Setup.** Admins can now set
flat **Setup Pay** and **Teardown Pay** amounts alongside the driver's deadhead
rate.

**Work Trackers →** open a trip. When **Setup Required** or **Teardown Required**
is selected, the matching **Line Items** row now uses that driver's saved rate.
The calculator beside **Driver Pay** sets the payment to the full line-items total,
including hauling, deadhead, setup, teardown and any custom work.`,
    },
  ],
};
