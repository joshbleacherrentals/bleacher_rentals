import type { Release } from "../types";

export const release: Release = {
  version: "1.46.0",
  releasedOn: "2026-12-16",
  title: "Marketing emails, only with a yes",
  blurb: "Clients can tick a box when they sign to get tips and offers by email.",
  changes: [
    {
      slug: "marketing-consent",
      title: "Clients can say yes to marketing email when they sign",
      area: "quotes",
      summary: "Never ticked in advance, and never required.",
      big: true,
      details: `On the **Approve & Sign** tab of the public quote page, the client now sees an optional checkbox under the name field: "Yes, send me event planning tips, seating ideas and special offers from Bleacher Rentals by email. I can unsubscribe at any time." Under it, a small line shows who is writing: your office name, address and phone, and the website.

- **Never ticked in advance, and never required.** Signing works exactly as before whether the box is ticked or not.
- **French quotes show the French text,** English quotes the English one.
- **The box is hidden** when the contact has no email, and when they already said yes for that same email on an earlier signing, so a repeat client is not asked twice.
- **Proof is kept.** When the client ticks the box and signs, the system stores who agreed, which email, when, on which event, and the exact words and sender line they saw. These records can never be edited or deleted.
- **Nothing to do for account managers.** There is no new button or page. The records are not shown anywhere in the app yet.`,
    },
  ],
  permissions: `- **Marketing consent records:** only the client creates one, by ticking the box when signing. Nobody can add, change or delete one from the app. Administrators can read them in the database, but no page of the app shows them yet.
- The full list is on the **Permissions** page.`,
};
