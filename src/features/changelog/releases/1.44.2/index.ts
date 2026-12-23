import type { Release } from "../types";

export const release: Release = {
  version: "1.44.2",
  releasedOn: "2026-12-15",
  title: "One less false invoice warning",
  blurb: "An invoice with an empty Bill to is no longer reported as a different customer.",
  changes: [
    {
      slug: "missing-bill-to",
      title: "The invoice check no longer flags a missing Bill to",
      area: "accounting",
      summary: "The customer itself is still compared.",
      big: true,
      details: `On the **Billing** tab of a quote or booking, **Check again** compares the QuickBooks invoice with the quote. It used to report "Customer does not match" when the invoice had no separate **Bill to**, even though the customer was the right one.

- **Why it happened:** QuickBooks does not keep a Bill to that only repeats the customer's name. It prints the customer's name there instead, so the invoice looks as if the Bill to were empty.
- **What changed:** an empty Bill to is no longer counted as a difference. The customer itself is still compared, so an invoice made for a different customer is still reported.`,
    },
  ],
};
