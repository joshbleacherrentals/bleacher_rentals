import type { Release } from "../types";

export const release: Release = {
  version: "1.4.0",
  releasedOn: "2026-08-20",
  title: "Better photos on damage reports",
  blurb:
    "iPhone photos upload without errors, and a report only appears once all its photos have arrived.",
  changes: [
    {
      slug: "report-photos",
      title: "Smaller uploads, and iPhone photos just work",
      area: "bleachers",
      summary: "Up to 30 photos, made smaller before they upload.",
      big: true,
      details: `**Damage Reports page →** create or edit a report. Photos are now resized and
compressed before upload, and iPhone HEIC photos are converted automatically —
no more "invalid file type" errors when a driver's photo comes straight off
their phone.

- Up to **30 photos** per report.
- A damage severity, a note, and at least one photo are now required before
  you can save a report.`,
    },
    {
      slug: "photos-ready",
      title: "Reports no longer show up before their photos are ready",
      area: "bleachers",
      summary: "New reports stay hidden until every photo is uploaded.",
      big: true,
      details: `**Damage Reports page.** A report created over a weak signal used to appear
in the list right away, even while its photos were still uploading in the
background — looking incomplete or broken. New reports now stay hidden until
every photo is confirmed uploaded.

- Developers can click **Hiding Uploading Photos** (top-right) to reveal
  reports that are still mid-upload for troubleshooting.`,
    },
  ],
};
