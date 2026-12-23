import type { Release } from "../types";

export const release: Release = {
  version: "1.26.2",
  releasedOn: "2026-11-19",
  title: '"Quote signed" emails arrive again',
  blurb:
    "The email that tells you a customer signed was sometimes cut off. It now always has time to go out.",
  changes: [
    {
      slug: "signed-emails",
      title: 'Fixed: "Quote signed" emails that never arrived',
      area: "quotes",
      summary: "The signatures themselves were never lost.",
      big: true,
      details: `**Account managers:** when a customer signed one of your quotes, the "quote signed" email to you sometimes never arrived, while the payment emails always did. Thanks to Abby for spotting it.

- **What was wrong:** after a customer signs, the system builds the signed PDF and then sends two emails, one to the customer and one to the quote's account manager. That work was taking about as long as the time allowed, so the last email, yours, was often cut off. It now has plenty of time.
- **The signature itself was never lost.** It was always recorded and the quote was always marked **Booked**. Only the emails could be skipped.
- **Emails that were already missed are not resent.** To see what went out for a quote, open its **Log** tab → **Automatic Emails**.`,
    },
  ],
};
