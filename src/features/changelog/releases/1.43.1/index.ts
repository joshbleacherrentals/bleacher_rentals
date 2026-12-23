import type { Release } from "../types";

export const release: Release = {
  version: "1.43.1",
  releasedOn: "2026-12-11",
  title: "Unsent drafts are not emails",
  blurb: "Drafts from a colleague's Gmail no longer look like emails the customer received.",
  changes: [
    {
      slug: "no-gmail-drafts",
      title: "Unsent Gmail drafts no longer show up as emails",
      area: "messages",
      summary: "Drafts, spam and trash are skipped.",
      big: true,
      details: `When a contact's emails were pulled from Gmail (adding a contact, or **Pull again from Gmail** on a contact's **Emails** tab), the app also brought in **unsent drafts** from team members' Gmail and showed them as if they had been sent. A draft written to a customer could look like a real email the customer had received.

- Pulling a contact's emails now skips drafts, as well as spam and trash, like the live sync already did.
- Drafts already saved this way are being removed. Until that is done, one may still appear on a contact's **Emails** tab: if a team member does not remember sending an email, check their Gmail **Drafts**.`,
    },
  ],
  permissions: `- **Email Drafts Cleanup** (Dev Tools) is for developers only. It deletes saved emails that are still drafts in Gmail and never changes anything in Gmail.
- The full list is on the **Permissions** page.`,
};
