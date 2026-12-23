import type { Release } from "../types";

export const release: Release = {
  version: "1.43.2",
  releasedOn: "2026-12-11",
  title: "The cleanup finds more unsent drafts",
  blurb: "The cleanup now also finds drafts that were opened again in Gmail.",
  changes: [
    {
      slug: "drafts-cleanup",
      title: "The drafts cleanup now catches drafts that were opened again",
      area: "messages",
      summary: "So they no longer show as sent emails.",
      big: true,
      details: `**Email Drafts Cleanup** (Dev Tools) missed a draft if someone had opened or edited it in Gmail after it was saved in the app, because Gmail gives a draft a new reference each time it is saved. It now finds those drafts too and removes them, so a draft like the "Lehigh University bleacher rental inquiry" no longer shows on a contact's **Emails** tab as if it had been sent.`,
    },
  ],
};
