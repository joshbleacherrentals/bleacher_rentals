import type { Release } from "../types";

export const release: Release = {
  version: "1.1.2",
  releasedOn: "2026-08-14",
  title: "A shorter venue address on quotes",
  blurb: "The venue address is now one line on the quote page, the PDF and the Contract tab.",
  changes: [
    {
      slug: "venue-address",
      title: "A shorter event address",
      area: "quotes",
      summary: "Street and ZIP on one line, in all three places.",
      big: true,
      details: `1.1.1 tidied the **company** address. This does the **venue** address — the
one that says where the bleachers actually go. It's now a single line of
**street and ZIP** in all three places it shows up:

- **Public quote page** — the **Location / Venue** block in the header
- **The quote PDF** you email or download — the **Event Venue** block
- **Quotes & Bookings →** open a quote **→ Contract** tab — the **Venue**
  section

As before, nothing is lost: the street line already includes the city and
state, so the old second line was just repeating them.`,
    },
  ],
};
