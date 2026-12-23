import type { Release } from "../types";

export const release: Release = {
  version: "1.12.2",
  releasedOn: "2026-09-14",
  title: "No more duplicate driver bills",
  blurb: "A slow answer from QuickBooks can no longer lead to a second bill for the same week.",
  changes: [
    {
      slug: "no-duplicate-bills",
      title: "Create Bill no longer risks a duplicate bill on a slow response",
      area: "accounting",
      summary: "The app checks with QuickBooks first.",
      big: true,
      details: `**Work Trackers → a driver's week → Create Bill.** If a bill took a while to
finish creating, the page could time out before hearing back — even though
the bill had actually already been created in QuickBooks — and clicking
Create Bill again then created a second one for the same week. Create Bill
now confirms with QuickBooks first and only continues attaching the PDF
after that, so a slow response can no longer lead to a duplicate.`,
    },
  ],
};
