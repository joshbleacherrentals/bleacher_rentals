import type { Release } from "../types";

export const release: Release = {
  version: "1.19.1",
  releasedOn: "2026-10-22",
  title: "The Scorecard counts the day a quote was sent",
  blurb:
    "Quotes sent are now counted on the day they were first sent, not the day they were created.",
  changes: [
    {
      slug: "sent-date",
      title: "Scorecard counts quotes by the day they were sent",
      area: "quotes",
      summary: "That day never moves afterwards.",
      big: true,
      details: `**Scorecard.** **Number of Quotes Sent** and **Value of Quotes Sent** used to count a quote on the day it was created, even if it was sent days later. They now count it on the day it was first sent, and that date never moves afterwards, so changing a quote's status later doesn't shift the numbers. Quotes already sent before this update are counted on the day they were created.

**Quotes & Bookings.** The **See Data** buttons for these two figures now open the list filtered by the new **Quote Sent** date in the Filters panel, so you see exactly the quotes behind the number.`,
    },
  ],
};
