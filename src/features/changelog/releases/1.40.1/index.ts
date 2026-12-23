import type { Release } from "../types";

export const release: Release = {
  version: "1.40.1",
  releasedOn: "2026-12-08",
  title: "A steadier copy of past calls",
  blurb:
    "Nothing changes for you. The developers' page that copies past calls no longer stops partway.",
  changes: [
    {
      slug: "behind-the-scenes",
      title: "Behind the scenes",
      area: "general",
      summary: "It waits and tries again when Allô is busy.",
      big: true,
      details: `- The **Allô Backfill** page (Dev Tools, developers only) no longer stops partway with "Rate limit exceeded". It now copies calls a little more slowly, and waits a second and tries again whenever Allô asks it to slow down. Calls and texts arriving on their own get the same patience.`,
    },
  ],
};
