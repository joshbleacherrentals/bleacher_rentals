import type { Release } from "../types";

export const release: Release = {
  version: "1.1.1",
  releasedOn: "2026-08-13",
  title: "A shorter company address on quotes",
  blurb: "The company address on the client's quote page is now one line.",
  changes: [
    {
      slug: "company-address",
      title: "A shorter company address on the quote you send clients",
      area: "quotes",
      summary: "Street and ZIP on one line.",
      big: true,
      details: `On the **public quote page** — the link clients open — the company address
is now a single line of **street and ZIP**. It shows up in two spots: the
letterhead at the top, and the **Make checks payable to:** box beside the
**Totals** panel. Both used to wrap onto a second line carrying the city
and state.

Nothing is lost — the street line already carries the city and state, so
that second line was repeating them.`,
    },
  ],
};
