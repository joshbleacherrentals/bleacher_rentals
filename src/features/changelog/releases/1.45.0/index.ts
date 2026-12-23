import type { Release } from "../types";

export const release: Release = {
  version: "1.45.0",
  releasedOn: "2026-12-15",
  title: "How likely is this quote to be signed?",
  blurb:
    "Set your estimate on the quote page in one click. A quote can no longer be saved before its tax has loaded.",
  changes: [
    {
      slug: "signing-likelihood",
      title: "Signing likelihood on the quote page",
      area: "quotes",
      summary: "From 0 to 100 percent, on the Contract tab.",
      big: true,
      details: `On the **Contract** tab of a quote that is **New** or **Quote Sent**, a new **Signing likelihood** button shows your estimate, in percent, that the client signs. It shows a dash until someone sets one.

- **Set it in one click:** the button opens a small window with quick buttons for 0%, 25%, 50%, 75% and 100%, and a number field with **−** and **+** for any other value. Everything saves at once; there is no Save button. **Clear** removes the number.
- **Only whole numbers from 0 to 100** are accepted. Anything else is refused with a message and nothing is saved.
- **Who can change it:** the same people who can edit the quote. Everyone else who opens the quote sees the number but cannot change it.`,
    },
    {
      slug: "tax-before-saving",
      title: "A quote can no longer be saved without its tax",
      area: "quotes",
      summary: "Save waits until QuickBooks has returned the rate.",
      big: true,
      details: `Before, saving a quote while the tax rate was still loading from QuickBooks stored the quote with no tax, and the client was billed without it.

- **Save, Preview PDF and Send Quote now wait** until QuickBooks has returned the tax rate.
- **If the rate cannot be loaded,** the buttons stay off and a **Retry** appears. Typing the tax by hand is the way out.`,
    },
    {
      slug: "backlog-tickets",
      title: "Every office role can file backlog tickets",
      area: "general",
      summary: "Viewers and accountants can now submit and edit them.",
      details: `On the **Backlog** page (**Request a Feature** in the header menu), **viewers** and **accountants** can now submit and edit tickets, including the ticket's chat and attachments. Before, viewers could only read them and accountants had no access.

- Deleting a ticket, moving it into a sprint and the sprint boards are still for administrators and developers only.`,
    },
  ],
  permissions: `- **Signing likelihood:** administrators change it on any quote; account managers only on quotes they created. Viewers and accountants see it but cannot change it.
- **Backlog tickets:** viewers and accountants can submit and edit them. Nobody new can delete them.
- The full list is on the **Permissions** page.`,
};
