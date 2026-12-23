import type { Release } from "../types";

export const release: Release = {
  version: "1.39.0",
  releasedOn: "2026-12-07",
  title: "Calls and texts in the app",
  blurb:
    "Calls and texts from our phone lines show on the contact, next to emails. A quote has one timeline for everything.",
  changes: [
    {
      slug: "calls-and-texts",
      title: "Calls and texts from Allô, next to emails",
      area: "messages",
      summary: "With recordings, summaries and transcripts.",
      big: true,
      details: `Calls and texts made on our Allô phone lines now show up in the app.

- **On a contact's page**, the **Activities** card has new tabs: **All**, **Emails**, **Calls** and **Texts**. **All** opens first and lists everything with that contact in one list, newest first.
- **Calls** shows each call's direction, whether it was answered or missed, its length and who took it. Click a call for Allô's summary, **Play recording**, and **Show transcript**.
- **Texts** reads like a phone conversation: oldest at the top, the latest at the bottom where it opens. Pictures load when you click **Show picture**. A text that did not deliver is marked in red.
- Calls and texts are found by the contact's **phone number**. A contact with no number asks for one, and everyone sharing an office number sees that number's history.`,
    },
    {
      slug: "one-messages-tab",
      title: "One Messages tab on quotes",
      area: "messages",
      summary: "Chat, emails, calls and texts in date order.",
      big: true,
      details: `A quote's **Messages** tab (also on the accountant's invoice page) is now one timeline instead of Internal and External.

- **All** shows the team's internal chat together with the emails, calls and texts with the quote's contact, in date order.
- Buttons on the right pick whose: the **Main** contact or the **Finance** contact.
- **Internal** is the same team chat as before, with replies, mentions and read receipts.
- Everything shown is with that person, not only what is about this quote.
- Texts and internal messages now look the same: initials, name and time above each message, ours on the right.

The tab you are on is kept in the address, so a refresh stays on it. Long lists scroll inside the card instead of moving the whole page.`,
    },
    {
      slug: "behind-the-scenes",
      title: "Behind the scenes",
      area: "general",
      summary: "A page for developers, and an early change to the database.",
      details: `- **Allô Backfill** (Dev Tools, developers only) copies Allô's past calls and texts into the app. Running it again only adds what is new.
- The tables behind calls and texts reached production on December 7, ahead of this release, when a branch was pushed straight to production by mistake. Nothing showed in the app until now. Pushes straight to production are now blocked on our machines.`,
    },
  ],
  permissions: `- **Calls and texts:** admins, account managers, viewers and accountants can read every contact's calls and texts and play recordings. Nobody can change them in the app; they come from Allô.
- **Quote internal chat:** unchanged. Admins, account managers and accountants can use it.`,
};
