import type { Release } from "../types";

export const release: Release = {
  version: "1.42.1",
  releasedOn: "2026-12-09",
  title: "Email text fills itself in",
  blurb: "The text of older emails is saved overnight, so they open faster.",
  changes: [
    {
      slug: "overnight",
      title: "Email text fills itself in overnight",
      area: "messages",
      summary: "Newest first, a few thousand a night.",
      big: true,
      details: `When a contact is added, the app saves their past emails straight away, but for a contact with many emails it could leave some without their text saved. Those emails still opened, just more slowly the first time.

- **Every night, the app now finishes the job:** after catching any contacts it missed, it spends up to five minutes saving the text of emails that still have none, newest first. A few thousand a night, so nobody needs to run the **Email Bodies Backfill** page any more.
- **Opening an email** still saves its text at once, as before.`,
    },
  ],
  permissions: `- Unchanged. The nightly job runs on its own and changes no one's access.`,
};
