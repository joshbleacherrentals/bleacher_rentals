import type { Release } from "../types";

export const release: Release = {
  version: "1.49.0",
  releasedOn: "2026-12-18",
  title: "Card fees and clearer invoice PDFs",
  blurb:
    "Repairs can include the fee a vendor charged for paying by card. The invoice PDF now shows what was paid and what is left.",
  changes: [
    {
      slug: "credit-card-fee",
      title: "A repair service has a Credit Card Fee",
      area: "bleachers",
      summary: "The fee counts in the cost of the repair and every report.",
      big: true,
      details: `In the **Add service** and **Edit service** window of a repair, there is a new amount, **Credit Card Fee**, between **Freight** and **Total**. Type the fee the vendor charged for paying by card. Leave it empty and it counts as 0.

- **It is part of the cost.** The **Total** of the service, the cost of the repair, the **ROI** tab of the Accountant page and the **Dashboard & Analytics** figures (including **Welding Spend**) all include it now.
- **It is shown on its own** in the list of services of a repair, as a **Credit Card Fee** column in the **Repairs** table, and as a fifth column in the **Completed Repairs Cost Breakdown** block of **Dashboard & Analytics**.
- **Nothing changes for the past.** Every service saved before today has a fee of 0, so no existing total, ROI or report moves.`,
    },
    {
      slug: "invoice-pdf",
      title: "The invoice PDF shows what is still owed",
      area: "quotes",
      summary: "Total paid, remaining balance and the payment history.",
      big: true,
      details: `The PDF of a **booked** event (the invoice, as the client downloads it or receives it by email) now carries **Total Paid** and **Remaining Balance** under the total, and a **Payment History** table: date, amount, method, status and a receipt link. They are the same figures as on the client's **Pay Invoice** tab, so the page, the download and the email agree. An invoice nobody has paid yet says so.

- **"Valid until" is gone from invoices.** An invoice is money owed now, so it has no expiry date. Quotes that are not booked yet still show it.`,
    },
    {
      slug: "festive-header",
      title: "A festive header, and a birthday",
      area: "general",
      summary: "Snow until January 14, and confetti for Mike.",
      details: `- **From 20 December to 14 January** the header at the top of every page has falling snow, a snow drift in the corner and a Santa hat on your user button.
- **On 18 and 19 December** the header also has confetti, balloons and a party-hat photo for Mike's birthday.

Both are only decoration, and the snow stops for anyone whose device is set to reduce motion.`,
    },
  ],
  permissions: `- **Credit Card Fee:** the same people as the other amounts of a service. Administrators and maintainers add and edit it; viewers can read it. No role gains or loses anything.
- **The invoice PDF** changes only what it prints, not who can open it.
- The full list is on the **Permissions** page.`,
};
