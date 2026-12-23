import type { Release } from "../types";

export const release: Release = {
  version: "1.35.0",
  releasedOn: "2026-12-04",
  title: "Nightly backups",
  blurb:
    "The whole database is copied to Google Drive every night. Nothing changes in the app itself.",
  changes: [
    {
      slug: "nightly-backups",
      title: "Nightly backups to Google Drive",
      area: "general",
      summary: "The data every night, and the files every Sunday.",
      big: true,
      details: `Every night the whole database is copied to the **DB Backups** shared drive in Google Drive, so the company's data can be brought back even if the database is deleted.

- **Every night:** all bookings, events, contacts, drivers, payments and settings.
- **Every Sunday:** every uploaded file (contracts, damage and inspection photos, driver documents), and a full copy of the app's code.
- Backups can be added but not deleted by the automatic job. Old ones are cleared by hand, about once a quarter, when a restore is tested.

Nothing changes in the app itself.`,
    },
  ],
  permissions: `- **The backups:** only the people added to the **DB Backups** shared drive (the owners) can open them. They hold every customer's details and every driver's pay, so keep that list short.`,
};
