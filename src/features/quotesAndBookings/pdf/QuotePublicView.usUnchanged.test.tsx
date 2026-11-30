import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { QuotePublicView } from "./QuotePublicView";
import { buildSampleQuoteData } from "./sampleQuoteData";

/**
 * Guard: the customer's page of a US quote must not change at all
 * (docs/specs/sales-office-hst-number.md, D1, §6). The markup of the US sample quote is compared
 * with a file recorded from the code as it was BEFORE the HST number existed.
 *
 * If this fails after a change to the HST number, the US page changed: that is a bug. Re-record
 * the file only for a deliberate change of the page's markup made for another reason.
 */

const office = {
  name: "Bleacher Rentals Florida LLC",
  street: "7901 4th Street North",
  zip: "33702",
};

describe("a US customer's page is the markup it was before the HST number", () => {
  for (const language of ["en", "fr"] as const) {
    it(language === "en" ? "English" : "French", async () => {
      const data = { ...buildSampleQuoteData({ ...office, paymentInfo: "" }), language };
      const html = renderToStaticMarkup(createElement(QuotePublicView, { data }));
      await expect(html).toMatchFileSnapshot(`./__snapshots__/quotePublicView.us.${language}.html`);
    });
  }
});
