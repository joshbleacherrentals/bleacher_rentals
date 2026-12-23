import type { Release } from "../types";

export const release: Release = {
  version: "1.40.0",
  releasedOn: "2026-12-08",
  title: "Calls and texts arrive on their own",
  blurb: "A call or text now shows up in the app within seconds.",
  changes: [
    {
      slug: "arrive-on-their-own",
      title: "Calls and texts arrive on their own",
      area: "messages",
      summary: "A call's summary follows a little later.",
      big: true,
      details: `Calls and texts on our Allô lines now show up in the app within seconds, with nobody having to copy them in.

- A contact's **Calls** and **Texts** tabs, and **All**, show a call as soon as it ends and a text as soon as it is sent or received.
- When Allô finishes a call's **summary** a little later, the call updates to show it.`,
    },
    {
      slug: "behind-the-scenes",
      title: "Behind the scenes",
      area: "general",
      summary: "A page for developers.",
      details: `- The **Allô Backfill** page (Dev Tools, developers only) still fills in anything older, and anything missed while the app could not be reached.`,
    },
  ],
  permissions: `- No change. Calls and texts are still read-only in the app, for the same roles as before.`,
};
