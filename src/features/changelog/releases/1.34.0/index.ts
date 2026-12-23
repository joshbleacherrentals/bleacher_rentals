import type { Release } from "../types";

export const release: Release = {
  version: "1.34.0",
  releasedOn: "2026-12-04",
  title: "Settings for maintenance",
  blurb:
    "Manage damage categories and the yearly budget on a new page. The analytics now count open damage reports.",
  changes: [
    {
      slug: "maintenance-settings",
      title: "A new Maintenance Settings page",
      area: "bleachers",
      summary: "Damage categories, and a budget for each year.",
      big: true,
      details: `A new **Maintenance Settings** page under **Configuration**, for admins and maintainers.

- **Damage Categories tab:** add a category, rename it, **Deactivate** it so it is no longer offered on new damage reports and repairs, or **Reactivate** it. Nothing is ever deleted. Once a damage report or a repair uses a category its name is locked (**Edit** is greyed out), so old records never change what they say.
- **Budget tab:** the yearly maintenance budget that **Dashboard & Analytics** compares the spend with. One budget per year and currency (USD or CAD), and any of them can be edited at any time. When a year has both, the dashboard adds the CAD one to the USD one at 1 USD = 1.37 CAD.`,
    },
    {
      slug: "analytics",
      title: "Dashboard & Analytics counts damage reports",
      area: "bleachers",
      summary: "Open damage reports now decide which bleachers are ready.",
      big: true,
      details: `- **Active Open Work Orders** now counts the bleachers that have an open damage report, with the number of reports under it. It used to count open repairs.
- **Bleachers Ready** is now the share of bleachers with no open major damage report. Repairs no longer decide it.
- **Completed Repairs Cost Breakdown** is a new row at the bottom of the page: the labor, parts, tax and freight of completed repairs, in US dollars, for the year picked at the top.`,
    },
    {
      slug: "optional-severity",
      title: "Severity is optional on repairs",
      area: "bleachers",
      summary: 'Pick "No severity" when it does not apply.',
      details: `In the **Add service** and **Edit service** windows you no longer have to pick a severity. The list has a **No severity** entry, and a service without one shows a dash.`,
    },
    {
      slug: "no-price-bookings",
      title: "Finished bookings with no price",
      area: "accounting",
      summary: "They no longer wait to be entered in QuickBooks.",
      details: `Booked events that already ended and have no price (0 or empty) now have the **QuickBooks Invoice** box on their Billing tab ticked, so they no longer count as still to be entered in QuickBooks. Nothing else on those events changes, and nothing is written to their Log.`,
    },
  ],
  permissions: `- **Maintenance Settings:** admins and maintainers, both tabs. Nobody else sees the page.
- **Dashboard & Analytics:** still admins, viewers and maintainers, read-only.
- **Repairs:** whoever could edit a service before can now leave its severity empty.`,
};
