import type { Release } from "../types";

export const release: Release = {
  version: "1.36.0",
  releasedOn: "2026-12-04",
  title: "Easier backups to find",
  blurb: "Backups have one folder per day, with a Google Sheet of every signed event.",
  changes: [
    {
      slug: "daily-folders",
      title: "Backups: one folder per day, and a sheet of every signed event",
      area: "general",
      summary: "Folders older than 30 days clear themselves.",
      big: true,
      details: `The nightly backups in the **DB Backups** shared drive are easier to find and look after themselves.

- **One folder per day**, named like \`2026-12-04\`. Every backup made that day goes in it.
- **Old backups clear themselves:** day folders older than 30 days move to the drive's trash. Google keeps them there for another 30 days, so one deleted by mistake can be restored from the trash.
- **A Google Sheet of every signed event** is added each night, one row per event. It has dates, customer, venue, account manager, totals, amount paid, balance due and bleachers, and it opens straight in Google Sheets, without needing the app.
- **The code is now copied every night,** not only on Sundays. The driver app and the sync service are copied into the same day folders each night too, so every day has a full set even when nothing was released.

Uploaded files (contracts, photos, driver documents) are still copied every Sunday. Nothing changes in the app itself.`,
    },
  ],
  permissions: `- **The backups:** only the people added to the **DB Backups** shared drive (the owners) can open them. The automatic job can now also move old backups to the trash, so a leaked backup key could trash them too. Anything trashed stays recoverable for 30 days.`,
};
