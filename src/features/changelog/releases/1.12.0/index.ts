import type { Release } from "../types";

export const release: Release = {
  version: "1.12.0",
  releasedOn: "2026-09-10",
  title: "Annual inspections and the Maintainer role",
  blurb:
    "Every bleacher has an inspection due date, and a new role looks after the list. Drivers can confirm or close damage.",
  changes: [
    {
      slug: "annual-inspections",
      title: "Annual bleacher inspections, tracked and chased automatically",
      area: "bleachers",
      summary: "Yellow 30 days before the due date, red at 7 days.",
      big: true,
      details: `**Sidebar → Annual Inspections** (admins and viewers; a new role, below, owns
this page). Every bleacher now has an inspection record — a due date, the
certificate, and a note — instead of living in someone's memory or a
spreadsheet. A bleacher is flagged **yellow 30 days before it's due, red at 7
days, and red once it's overdue**, and the list can be filtered down to just
what needs attention.

Recording an inspection is unchanged for account managers — still done from
the bleacher's own edit sheet — but the queue page itself belongs to the new
Maintainer role.`,
    },
    {
      slug: "maintainer-role",
      title: "A new team role: Maintainer",
      area: "general",
      summary: "For whoever looks after the annual inspections.",
      big: true,
      details: `**Manage Team → + New User.** Maintainer is a role built for one job: owning
the Annual Inspections queue. A maintainer sees Annual Inspections and nothing
else, and they're the only one who gets chased about it — the notification
badge and row highlighting only ever appear for a maintainer, so it reads as a
real to-do list instead of noise everyone learns to ignore.`,
    },
    {
      slug: "fixed-by-driver",
      title: "A driver can mark damage already fixed — close it without a maintenance event",
      area: "bleachers",
      summary: "Close a report without a maintenance event.",
      details: `**Damage Reports → open a report.** When a driver has already fixed something
themselves, the report now shows **"Fixed by [Driver] on [date]"**, and a
**Mark as Resolved** button sits next to Create Maintenance to Resolve — no
need to invent a maintenance event for a repair that never has to happen.`,
    },
    {
      slug: "confirmed-damage",
      title: "Duplicate damage reports become one",
      area: "bleachers",
      summary: "One report with a count, instead of duplicates.",
      details: `**Damage Reports → open a report.** Drivers who see damage someone already
reported now confirm the existing report instead of filing a second one about
the same thing. That report shows **"Confirmed by N drivers"** with who and
when, so a quiet damage list reads as "handled," not as "nobody's reporting
anymore."`,
    },
    {
      slug: "maintainer-setup",
      title: "Maintainer accounts no longer look unfinished",
      area: "general",
      summary: 'Fixed a wrong "Incomplete User Setup" warning.',
      details: `**Manage Team.** The "Incomplete User Setup" check didn't know about the new
Maintainer role, so a maintainer account looked broken and the banner implied
they couldn't sign in. Fixed.`,
    },
    {
      slug: "finance-copies",
      title: "Finance gets a copy of quote and payment emails",
      area: "accounting",
      summary: "Signed quotes and payments also go to finance.",
      details: `Every "quote signed" and "payment made" email that goes to an account manager
now also goes to finance@bleacherrentals.com — no more waiting to hear
secondhand.`,
    },
  ],
};
