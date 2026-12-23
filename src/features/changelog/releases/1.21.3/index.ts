import type { Release } from "../types";

export const release: Release = {
  version: "1.21.3",
  releasedOn: "2026-10-30",
  title: "Emails that would not open",
  blurb:
    'Emails in a thread open normally again, and accountants no longer get a "Forbidden" error.',
  changes: [
    {
      slug: "open-emails",
      title: "Opening emails, and accountant access",
      area: "messages",
      summary: "Two fixes for emails and accountants.",
      big: true,
      details: `**Contact → Emails tab → an email's thread.** Some emails in a thread showed "That mailbox has no email with that id on a contact" instead of their text. They open normally now.

**Accountants.** An accountant who isn't also an admin got a "Forbidden" error on actions like creating an invoice or pulling emails from Gmail. Those actions work for accountants now.`,
    },
  ],
};
