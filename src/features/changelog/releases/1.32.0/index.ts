import type { Release } from "../types";

export const release: Release = {
  version: "1.32.0",
  releasedOn: "2026-11-30",
  title: "The first payment is due on signing",
  blurb:
    "The first payment of a quote is now due the day it is booked, so nobody has to set that date. Accountants also get a KPI tab.",
  changes: [
    {
      slug: "due-on-signing",
      title: "The first payment is due the day the quote is booked",
      area: "quotes",
      summary: "It reads On signing until then.",
      big: true,
      details: `The first installment of every payment schedule is now tied to the booking, not to a date someone picks.

- **Creating or editing a quote, Payment Schedule:** the first installment reads **On signing** and has no date to set. It cannot be deleted or re-dated by hand.
- **When the quote is first booked** — the client signs it, or a manager sets it to Booked — that day becomes the first installment's due date, once, and it never moves after that. Recording a payment does not cancel the signature.
- **The quote PDF and the client's quote page** show **On signing** for the first payment until the quote is booked.
- **Existing events:** booked events that are already finished now have their first payment due on the day they were signed (or booked). Booked events still to come keep the date they had. Drafts, quotes and lost events show On signing.`,
    },
    {
      slug: "kpi-tab",
      title: "KPI tab on the Accountant page",
      area: "accounting",
      summary: "How many days it takes to collect deposits and final payments.",
      big: true,
      details: `A new **KPI** tab on the Accountant page, for accountants and admins, with two numbers:

- **Days to collect Deposit** and **Days to collect Final Payment** — on average, how many days after a payment was due it was paid in full.
- Pick the period with **This month** and the other presets, or any From and To dates. Only payments paid in full in that period count; a payment made early is left out.`,
    },
    {
      slug: "fixes",
      title: "Fixes",
      area: "quotes",
      summary: "No more double quotes after a failed save.",
      details: `- **Creating a quote:** if saving a new quote failed half-way and you pressed Save again, it could create the same quote twice. It now saves once and keeps editing that quote.
- **Quote PDF:** the payment button now reads **Pay now**. The client's quote page keeps **Pay Invoice**.`,
    },
  ],
  permissions: `- **KPI tab:** admins and accountants, read-only. Account managers and viewers still see each booking's payments on its Billing tab.
- **First installment date:** nobody sets it by hand; the booking sets it.`,
};
