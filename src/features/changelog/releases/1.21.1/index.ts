import type { Release } from "../types";

export const release: Release = {
  version: "1.21.1",
  releasedOn: "2026-10-30",
  title: "Gmail works on the live site",
  blurb: "Sending and updating a contact's emails failed on the live site. That is fixed.",
  changes: [
    {
      slug: "gmail-fix",
      title: "Gmail fix for the live site",
      area: "messages",
      summary: "Send, reply and forward from a contact.",
      big: true,
      details: `**Contact → Emails tab.** Sending (**Reply**, **Reply all**, **Forward**, **Compose**) and keeping a contact's emails up to date failed on the live site because the app couldn't sign in to Google. That's fixed.

**Permissions page.** The "Connect Your Gmail" row is gone. Nobody connects a Gmail account anymore, since the app handles company mailboxes itself.`,
    },
  ],
};
