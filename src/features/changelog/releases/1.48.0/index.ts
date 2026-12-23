import type { Release } from "../types";

export const release: Release = {
  version: "1.48.0",
  releasedOn: "2026-12-17",
  title: "Overdue deposits on the Dashboard",
  blurb:
    "A gold badge marks events with an overdue deposit. Addresses must now be picked from the list, so a typed one can no longer get lost.",
  changes: [
    {
      slug: "overdue-deposit-badge",
      title: "The Dashboard flags events with an overdue deposit",
      area: "dashboard",
      summary: "A gold dollar badge that opens the invoice.",
      big: true,
      details: `On the **Dashboard**, an event whose deposit is overdue now wears a small **gold dollar badge**. It marks the same events that the **Deposits** list of the **Collections** tab shows: something is overdue, but less than what is still to be paid.

- **Hover the badge** to see how many days the deposit is overdue.
- **Click it** to open that booking's invoice page in a new tab.
- **Only administrators and accountants see it.** Account managers and viewers see the Dashboard exactly as before.
- A booking whose whole balance is overdue has no badge: it is in the **Collections** list instead.`,
    },
    {
      slug: "pick-an-address",
      title: "A typed address must be picked from the list",
      area: "work-trackers",
      summary: "Saving no longer keeps the old address without telling you.",
      details: `On the **work tracker** modal, the **pickup** and **drop-off** address fields no longer let you save text that was typed but never chosen. Before, typing an address and pressing Save quietly kept the old one.

- **The field turns red** with "Choose an address from the list" once you leave it with typed text that was not picked.
- **Save is refused** with the same message until you pick a suggestion, or clear the field. Leaving an address empty is still allowed.`,
    },
    {
      slug: "accented-provinces",
      title: "Québec and other accented provinces land in the right zone",
      area: "general",
      summary: "They no longer show as an unknown zone.",
      details: `An event or venue whose state or province is written with an accent (**Québec**, for example) is now matched to its zone, the same as the spelling without the accent. Before, such an event could show as **unknown** zone.`,
    },
  ],
  permissions: `- **The overdue-deposit badge** on the Dashboard: administrators and accountants. Account managers and viewers do not see it.
- The full list is on the **Permissions** page.`,
};
