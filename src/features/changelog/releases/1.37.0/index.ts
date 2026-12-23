import type { Release } from "../types";

export const release: Release = {
  version: "1.37.0",
  releasedOn: "2026-12-06",
  title: "An email when a quote is lost",
  blurb: "After you mark a quote Lost, the email to the customer is ready to send.",
  changes: [
    {
      slug: "quote-lost-email",
      title: "Rejection email when a quote is marked Lost (quote page)",
      area: "quotes",
      summary: "Send it, change it or skip it.",
      big: true,
      details: `When you mark a quote **Lost** with the status button on the quote's **Contract** tab, the send screen now opens straight after you save the reason, with the rejection email already written.

- **Press Send** to let the customer know, or **Don't send** to skip it. The quote stays Lost either way.
- It is the same screen as **Send to Client**: change To, Cc, Bcc or the subject, or add a file, for this one email. No quote PDF is attached.
- The email is the rejection text the team already sends ("Thank you for considering Bleacher Rentals…"). Admins can change it under **Sales Offices → Automatic Emails**, where it is called **Quote lost — notify client**.
- The quote's **Log** tab shows **Rejection Email Sent to …**, so you can see later whether the customer was told. It is not counted as a quote sent.

Marking a quote Lost from the dashboard event window or the quote edit page does not offer the email yet.`,
    },
  ],
  permissions: `- **The rejection email:** admins and account managers, the same people who can use Send to Client. An accountant can still mark a quote Lost, but is not offered the email.`,
};
