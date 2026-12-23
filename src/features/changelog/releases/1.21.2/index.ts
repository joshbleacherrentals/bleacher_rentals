import type { Release } from "../types";

export const release: Release = {
  version: "1.21.2",
  releasedOn: "2026-10-30",
  title: "Past emails on the live site",
  blurb: "Pull from Gmail now works on the live site, and emails open with their full text.",
  changes: [
    {
      slug: "pull-from-gmail",
      title: "Contact emails work on the live site",
      area: "messages",
      summary: "Past emails from every company mailbox.",
      big: true,
      details: `**Contact → Emails tab.** **Pull from Gmail** now works on the live site. It brings in a contact's past emails from every company mailbox. Admins, account managers and accountants can use it.

**Opening an email.** An email you received now opens with its full text on the live site. Viewers can open them too.

**Permissions page.** There's a new "Pull Emails from Gmail" row that shows who can use the button.`,
    },
  ],
};
