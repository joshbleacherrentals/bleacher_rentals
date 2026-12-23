import type { Release } from "../types";

export const release: Release = {
  version: "1.45.2",
  releasedOn: "2026-12-16",
  title: "The booked date stays put",
  blurb: "A quote that is signed a second time keeps the day it was first signed.",
  changes: [
    {
      slug: "first-signed-day",
      title: "A quote keeps the day it was first signed",
      area: "quotes",
      summary: "The Sales Scorecard counts it on that day.",
      big: true,
      details: `When a signed quote went back to **Quote Sent** or **Unsigned Changes** (or was marked **Lost** by mistake) and was then signed again, its booked date jumped to the day it was re-signed. It now keeps the day it was first signed.

- **Changing the status** with the status button on a quote's **Contract** tab never changes the booked date anymore. The **Booked** button next to it is still how you correct the date by hand.
- **The Sales Scorecard** counts a quote in **Quotes Signed** and **Value of Quotes Signed** only while it is **Quote Signed**. A quote sent back to the client no longer counts as a sale until it is signed again, and then it counts on its original day.
- **The Quotes & Bookings list** shows a date in the **Booked** column, and in the booked-date filter, sort and CSV export, only for quotes that are signed.`,
    },
  ],
};
