import type { Release } from "../types";

export const release: Release = {
  version: "1.53.1",
  title: "Borrowed bleachers, alert marks and header menus",
  blurb:
    "The zone that borrows a bleacher can handle its work trackers, account managers see the same alert marks as admins, and the menus in the header open on top of the page.",
  announce: false,
  changes: [
    {
      slug: "borrowed-bleacher-work-trackers",
      title: "Work trackers on a borrowed bleacher",
      area: "work-trackers",
      summary:
        "Account managers of the borrowing zone can add and change them on the sub-rental's days.",
      big: true,
      details: `When your zone borrows a bleacher through an accepted sub-rental, you can now handle its work trackers on the days of the sub-rental.

- **Add one from the Dashboard.** It no longer says the bleacher is subrented out when you are also an account manager of the zone that lends it.
- **Change one from any page**, not only when you open it from the Dashboard.
- **The lead of the borrowing zone can release it**, as well as the lead of the bleacher's own zone.`,
      tryIt: { label: "Open the Dashboard", href: "/dashboard" },
    },
    {
      slug: "alert-marks-for-account-managers",
      title: "Account managers see every alert mark",
      area: "dashboard",
      summary: "The red ! on the Dashboard is the same for account managers as for admins.",
      big: true,
      details: `On the **Dashboard**, account managers now see the red **!** of every alert, whoever it belongs to. The alerts menu in the header still lists only your own.

A mark that stayed after the problem was fixed now goes away when that event or work tracker is saved again.`,
      tryIt: { label: "Open the Dashboard", href: "/dashboard" },
    },
    {
      slug: "header-menus-on-top",
      title: "Header menus open on top of the page",
      area: "general",
      summary: "Alerts, chat messages and the Product menu no longer slide under the page.",
      details: `The **alerts**, **chat messages** and **Product** menus in the header now open above the headings that stay at the top of some pages, instead of going under them.`,
    },
  ],
  permissions: `- **Work trackers on a borrowed bleacher:** account managers of the borrowing zone can add and change them on the days of the sub-rental. Its lead can release them.
- **Alert marks on the Dashboard:** admins and account managers see all of them.
- The full list is on the [Permissions](/permissions) page.`,
};
