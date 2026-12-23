import type { Release } from "../types";

export const release: Release = {
  version: "1.12.1",
  releasedOn: "2026-09-14",
  title: "Clearer QuickBooks errors",
  blurb:
    "When QuickBooks refuses a driver's bill, the message now says what is wrong and where to fix it.",
  changes: [
    {
      slug: "bill-errors",
      title: "Clearer errors when a QuickBooks bill fails to create",
      area: "accounting",
      summary: "What is wrong, and where to fix it.",
      big: true,
      details: `**Work Trackers → a driver's week → Create Bill.** If QuickBooks rejects a
bill — a vendor, work tracker type's account, or tax code that's gone stale
in QuickBooks, or a connection that needs re-authenticating — the error now
says exactly what's wrong and where to go fix it, instead of a generic
"Failed to create bill in QuickBooks." No more guessing which setting broke.`,
    },
  ],
};
