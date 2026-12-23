import type { Release } from "../types";

export const release: Release = {
  version: "1.44.0",
  releasedOn: "2026-12-14",
  title: "Welding costs, and quote emails in your name",
  blurb:
    "See what welding work costs the fleet. You can edit a quote email before you send it, and it goes out as you.",
  changes: [
    {
      slug: "welding-spend",
      title: "Welding Spend on the Dashboard & Analytics page",
      area: "bleachers",
      summary: "Mark a service as welding and see the total.",
      big: true,
      details: `Repair services can now be marked as welding work, and the Dashboard & Analytics page shows what that work costs.

- **Mark a service as welding:** the **Add service** and **Edit service** window has a new **Welding** checkbox. A service you open to read shows **Welding: Yes** or **No**. Services entered before this release are not welding.
- **The Welding Spend card** adds up the four amounts of the welding services (labor, parts, tax and freight) for the period you choose, in USD. A CAD repair is converted the same way as in **Total Fleet Maintenance Spend**.
- **Show statistics:** the button at the bottom of the card opens a table of the welding services by damage category, with each category's share of the number of welding services and its sum. Services with no damage category are listed as **No category**.
- **A tidier page:** the six cards now share one size, the welding table opens in a full-width panel instead of stretching the card, and the CAD note moved up into the page header.`,
    },
    {
      slug: "edit-quote-email",
      title: "Edit the quote email before you send it, and it goes out as you",
      area: "quotes",
      summary: "For this send only. The template does not change.",
      big: true,
      details: `- **Edit the message:** in the preview of the quote email, click into the text and change it for this send only. Only the part the template leaves open can be edited; the rest of the email stays as it is. A template with no open part is not editable. The office's saved template is never changed.
- **It is sent as you:** when you press **Send** (and for the rejection email after a quote is marked Lost), the email now goes out in your name and from your address, not the account manager's. Automatic emails that nobody sends by hand still go out as the account manager.
- **New \`{{currentUser}}\` in email templates:** available for **Quote sent** and **Quote lost**. It is the person who pressed Send, and falls back to the account manager when nobody did. \`{{accountManager}}\` still means the event's account manager.`,
    },
    {
      slug: "resolve-damage",
      title: "Close a damage report without a repair",
      area: "bleachers",
      summary: "For damage that is gone, with nothing to repair.",
      details: `On the **Damage Reports** page, administrators and maintainers now get **Mark as Resolved** on any open report, beside **Create Maintenance to Resolve**. Before, it only appeared when a driver had marked the damage as fixed. Use it when the damage is gone and there is no repair to make.`,
    },
    {
      slug: "sales-offices",
      title: "The sales office window scrolls",
      area: "general",
      summary: "The window scrolls on a small screen.",
      details: `The **Add office** and **Edit office** window now scrolls, so every field can be reached on a small screen.`,
    },
  ],
  permissions: `- **Editing the quote email text:** administrators and account managers, for that one send.
- **Mark as Resolved on any open damage report:** administrators and maintainers. Account managers, drivers, viewers and accountants have no new access.
- The full list is on the **Permissions** page.`,
};
