import type { Release } from "../types";

export const release: Release = {
  version: "1.45.3",
  releasedOn: "2026-12-16",
  title: "Sent means Quote Sent",
  blurb: "Sending a new quote from its page now also changes its status to Quote Sent.",
  changes: [
    {
      slug: "marks-quote-sent",
      title: "Sending a quote from its page marks it Quote Sent",
      area: "quotes",
      summary: "The same as sending it from the quote form.",
      big: true,
      details: `Pressing **Send To Client** on a quote's page emailed the client but left the quote as **New**. Only **Send** on the quote form moved it to **Quote Sent**, so the status depended on where you sent it from.

- **Send To Client** on the quote page now moves a **New** quote to **Quote Sent** when you press **Send**, the same as the quote form. The change appears in the quote's **Log**.
- A quote that is already **Quote Sent**, **Quote Signed** or further along keeps its status when you send it again, and the rejection email offered after marking a quote **Lost** never changes the status.`,
    },
  ],
};
