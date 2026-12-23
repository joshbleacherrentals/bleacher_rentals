import type { Release } from "../types";

export const release: Release = {
  version: "1.43.0",
  releasedOn: "2026-12-10",
  title: "Maintainers plan their own trips",
  blurb:
    "Maintainers can create work trackers for repairs and maintenance. The Repairs page has a new filter.",
  changes: [
    {
      slug: "maintainer-work-trackers",
      title: "Work trackers for repairs and maintenance",
      area: "work-trackers",
      summary: "From a repair, a service or the Dashboard.",
      big: true,
      details: `Maintainers can now create and manage **Work Trackers** for repair and maintenance trips themselves, without asking an account manager.

- **Where to find it:** the **Work Tracker** button in a repair's window and in a service's window (next to **Edit**), and the truck icon on a Dashboard cell. From a service, the tracker opens with that service's bleacher already chosen.
- **What a maintainer can do:** pick any driver and the bleacher, set the date, type the amount in the **Line Items** tab, then save, release, cancel or delete the tracker. Any maintainer can change a tracker of this kind, whoever made it.
- **Driver rates at hand:** while typing the amount, the **Driver rates** box shows that driver's rate, tiers, deadhead, setup and teardown. It is read-only and never shows the driver's tax.
- **The type is fixed.** A maintainer's new tracker is always **Repair / Maintenance**. Trips and Site Visits open read-only for them.
- **The driver is told as usual:** saving or releasing the tracker sends the driver the same notification as before.
- **Administrators** get the **Work Tracker** button in a repair's and a service's window too.`,
    },
    {
      slug: "bleacher-type-filter",
      title: "Filter repairs by bleacher type",
      area: "bleachers",
      summary: "Next to the Zone filter on the Repairs page.",
      details: `The **Repairs** page has a new **Bleacher Type** filter next to **Zone**. It matches the types of the bleachers on each repair, and it is kept in the page address, so a filtered list can be shared. **Clear All Filters** clears it with the others.`,
    },
    {
      slug: "progress-bar",
      title: "A progress bar while the app downloads data",
      area: "general",
      summary: "At the top right, when a lot has to load.",
      details: `When someone is given a new role, or the data has to be loaded from scratch, a thin progress bar now fills under the links at the top right (hover it for the percentage). When the amount is not known, for example after a role is taken away, it pulses instead. Ordinary edits do not show it.`,
    },
    {
      slug: "roi-repair-trips",
      title: "Bleacher ROI no longer counts repair trips twice",
      area: "accounting",
      summary: "Repair trips were counted twice as a cost.",
      details: `On the **ROI** tab of the Accountant page, a Repair / Maintenance work tracker is no longer counted as a cost: what the driver is paid for a repair is already inside the repair, so it was counted twice. Trips and Site Visits are counted as before.`,
    },
  ],
  permissions: `- **Repair / Maintenance work trackers:** maintainers create, change, release, cancel and delete them. Administrators and account managers keep their current access. Viewers, accountants and drivers have no new access.
- **Driver rates inside a work tracker:** maintainers can read them there. The **Team** page stays closed to them.
- **Shared addresses are protected.** Through a repair tracker, a maintainer cannot change an address that an event, venue, company, driver, sales office or storage location also uses.
- The full list is on the **Permissions** page.`,
};
