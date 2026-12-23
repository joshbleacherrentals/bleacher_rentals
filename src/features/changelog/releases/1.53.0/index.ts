import type { Release } from "../types";
import { AlertTooltipDemo } from "./demos/AlertTooltipDemo";
import { BilledLockDemo } from "./demos/BilledLockDemo";
import { DeletedBleachersDemo } from "./demos/DeletedBleachersDemo";
import { ThemeDemo } from "./demos/ThemeDemo";

const OPEN_WORK_TRACKERS = { label: "Open Work Trackers", href: "/work-trackers" };
const OPEN_DASHBOARD = { label: "Open the Dashboard", href: "/dashboard" };

export const release: Release = {
  version: "1.53.0",
  title: "Billed weeks are locked, dark theme and clearer alerts",
  blurb:
    "A driver's week with a QuickBooks bill can no longer be changed by accident. Dash also gets a dark theme, and the Dashboard says what is wrong when you point at an alert.",
  announce: false,
  changes: [
    {
      slug: "billed-weeks-locked",
      title: "A week with a QuickBooks bill is locked",
      area: "work-trackers",
      summary: "Its work trackers cannot be changed unless an admin unlocks one with a reason.",
      big: true,
      Demo: BilledLockDemo,
      details: `Once a driver's week has a bill, its work trackers cannot be edited, deleted, released or change status, and none can be added or moved into that week. The work tracker window says so in a yellow bar. **Weeks that already have a bill are locked too.**

- **Only an admin can press Unlock to edit.** It asks for a reason and opens that tracker for one Save.
- **Finance is emailed** at finance@bleacherrentals.com with who changed what, and why.
- **Bill needs update** shows on the week when the change touches the bill. Press **Update Bill**.
- **Drivers keep working** in the driver app: status, inspections and the Bill of Lading number.
- **A week gets only one bill.** Creating it again updates the same one.
- **Auto Generate** leaves out trips that fall in a billed week, and says how many.`,
      tryIt: OPEN_WORK_TRACKERS,
    },
    {
      slug: "dark-theme",
      title: "Dark theme",
      area: "general",
      summary: "Pick System, Light or Dark at the bottom of the sidebar.",
      big: true,
      Demo: ThemeDemo,
      details: `Under **Appearance**, at the bottom of the sidebar, pick **System**, **Light** or **Dark**. System follows your computer's setting.

- **Everyone starts on Light.** Nothing changes until you pick another one.
- **Your choice is kept in this browser.** Another computer has its own.
- **Photos and videos keep their real colors.**`,
    },
    {
      slug: "alert-badge-tooltip",
      title: "Point at a red ! to see what is wrong",
      area: "dashboard",
      summary: "The Dashboard lists each alert on an event or work tracker when you hover.",
      big: true,
      Demo: AlertTooltipDemo,
      details: `Point at the red **!** on an event or a work tracker to read each alert and its details, without opening anything. A click on it still opens the event.`,
      tryIt: OPEN_DASHBOARD,
    },
    {
      slug: "deleted-bleachers",
      title: "See deleted bleachers on the Dashboard",
      area: "dashboard",
      summary: "Turn on Show deleted bleachers in Options to see their history.",
      big: true,
      Demo: DeletedBleachersDemo,
      details: `In **Options** on the Dashboard, turn on **Show deleted bleachers**. Their rows come back greyed and marked **Deleted**, so you can look up what they did.

These rows are **read-only**: no new events, notes or work trackers, and nothing can be dragged onto them. What is already there still opens. The setting is yours and is off until you turn it on.`,
      tryIt: OPEN_DASHBOARD,
    },
    {
      slug: "long-event-names",
      title: "Long event names end with three dots",
      area: "dashboard",
      summary: "A name that does not fit is cut cleanly.",
      details: `A name too long for its event now ends with **…** instead of being cut in the middle of a line.`,
    },
    {
      slug: "event-icons",
      title: "Icons on events stay whole",
      area: "dashboard",
      summary: "Alert, GoodShuffle and deposit icons no longer get cut or covered.",
      details: `Long names leave room for the icons, and the icons shrink when three events share a cell. The **deposit coin** now sits in the bottom right corner, on every event, so it no longer covers the other icons.`,
    },
  ],
  permissions: `- **Billed work trackers:** only admins can unlock one. Account managers, accountants and maintainers cannot change them.
- **Show deleted bleachers:** anyone with the Dashboard. The rows are read-only for everyone.
- **Appearance:** everyone picks their own.
- The full list is on the [Permissions](/permissions) page.`,
};
