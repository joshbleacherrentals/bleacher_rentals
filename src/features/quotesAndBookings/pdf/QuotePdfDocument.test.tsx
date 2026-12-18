import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement, type ReactNode } from "react";

// The real primitives draw to a PDF canvas. Swap them for plain elements so the document's
// text can be read back from markup: this test is about what the header says, not the layout.
vi.mock("@react-pdf/renderer", () => {
  const box = (tag: string) => {
    const Box = ({ children }: { children?: ReactNode }) => createElement(tag, null, children);
    return Box;
  };
  // A PDF Link carries its target in `src`; as markup that is an anchor's href.
  const Link = ({ children, src }: { children?: ReactNode; src?: string }) =>
    createElement("a", { href: src }, children);
  return {
    Document: box("div"),
    Page: box("div"),
    View: box("div"),
    Text: box("span"),
    Link,
    StyleSheet: { create: <T,>(styles: T) => styles },
    Font: { register: () => undefined },
  };
});

import { QuotePdfDocument } from "./QuotePdfDocument";
import { buildSampleQuoteData } from "./sampleQuoteData";

const office = { name: "Bleacher Rentals", street: "2454 Nixon Road", zip: "N3Y 4K6" };

/** A sample quote whose sales office has the given phone ("" = none on file). */
const dataWithPhone = (phone: string, language: "en" | "fr" = "en") => {
  const data = buildSampleQuoteData({ ...office, paymentInfo: "" });
  return { ...data, language, company: { ...data.company, phone } };
};

const render = (data: ReturnType<typeof dataWithPhone>) =>
  renderToStaticMarkup(createElement(QuotePdfDocument, { data }));

describe("QuotePdfDocument header", () => {
  it("shows the sales office's phone under its address", () => {
    const html = render(dataWithPhone("(519) 555-0142"));
    expect(html).toContain("P: (519) 555-0142");
    // Under the address, before anything else on the page.
    expect(html.indexOf("2454 Nixon Road")).toBeLessThan(html.indexOf("(519) 555-0142"));
    expect(html.indexOf("(519) 555-0142")).toBeLessThan(html.indexOf("Bill To"));
  });

  it("shows the phone even when the office has no street address on file", () => {
    const data = dataWithPhone("(519) 555-0142");
    const html = render({ ...data, company: { ...data.company, street: "" } });
    expect(html).toContain("P: (519) 555-0142");
  });

  it("uses the French prefix on a French document", () => {
    const html = render(dataWithPhone("(519) 555-0142", "fr"));
    expect(html).toContain("T : (519) 555-0142");
  });

  it("leaves the line out when the office has no phone", () => {
    const html = render(dataWithPhone(""));
    expect(html).not.toContain("P:");
  });
});

describe("QuotePdfDocument Valid until line", () => {
  const sample = dataWithPhone("");
  const withStatus = (status: string, validUntil = "2026-02-05", language: "en" | "fr" = "en") =>
    render({ ...sample, status, validUntil, language });

  it("is printed on a quote that has an expiry date", () => {
    for (const status of ["quoted", "draft"]) {
      const html = withStatus(status);
      expect(html, status).toContain("Valid until: Feb 5, 2026");
    }
  });

  it("is printed in French on a French quote", () => {
    // Markup escapes the apostrophe, so match the words either side of it.
    const html = withStatus("quoted", "2026-02-05", "fr");
    expect(html).toContain("Valide jusqu");
    expect(html).toContain("au 5 févr. 2026");
  });

  it("is left out of a quote with no expiry date", () => {
    expect(withStatus("quoted", "")).not.toContain("Valid until");
  });

  it("is left out of an invoice, whatever the event's expiry date", () => {
    const html = withStatus("booked");
    expect(html).not.toContain("Valid until");
    expect(html).not.toContain("Feb 5, 2026");
  });

  it("is left out of a French invoice", () => {
    expect(withStatus("booked", "2026-02-05", "fr")).not.toContain("Valide jusqu");
  });

  it("is left out when the status is written in another case", () => {
    expect(withStatus("Booked")).not.toContain("Valid until");
  });

  it("leaves the rest of an invoice's header in place", () => {
    const html = withStatus("booked");
    expect(html).toContain("INVOICE");
    expect(html).toContain(sample.quoteNumber);
    expect(html).toContain("Date: Jan 5, 2026");
  });
});

describe("QuotePdfDocument Pay now button", () => {
  const sample = dataWithPhone("");
  const customerPage = `https://app.example.com/quote/${sample.eventId}`;

  /** Every anchor in the document, as [href, visible text]. */
  const links = (html: string) =>
    [...html.matchAll(/<a href="([^"]*)">(.*?)<\/a>/g)].map((m) => [
      m[1],
      m[2].replace(/<[^>]+>/g, ""),
    ]);

  it("links to the customer's quote page", () => {
    const html = render({ ...sample, publicUrl: customerPage });
    expect(links(html)).toEqual([[customerPage, "Pay now"]]);
  });

  it("is on a quote and on an invoice alike", () => {
    for (const status of ["quoted", "booked"]) {
      const html = render({ ...sample, status, publicUrl: customerPage });
      expect(links(html), `status ${status}`).toEqual([[customerPage, "Pay now"]]);
    }
  });

  it("is in French on a French document", () => {
    const html = render({ ...dataWithPhone("", "fr"), publicUrl: customerPage });
    expect(links(html)).toEqual([[customerPage, "Payer maintenant"]]);
  });

  it("sits after the totals, so the customer reads the amount first", () => {
    const html = render({ ...sample, publicUrl: customerPage });
    expect(html.indexOf("TOTAL")).toBeLessThan(html.indexOf("Pay now"));
  });

  it("is left out when the address is not a full web link", () => {
    // A relative or empty link is dead inside a PDF; no button beats a button that does nothing.
    for (const publicUrl of ["", `/quote/${sample.eventId}`]) {
      expect(links(render({ ...sample, publicUrl })), `url "${publicUrl}"`).toEqual([]);
    }
  });
});

// docs/specs/sales-office-hst-number.md §5, §9: the office's HST number in the header.
describe("QuotePdfDocument HST number", () => {
  const withHst = (
    hstNumber: string | null,
    over: { phone?: string; street?: string; language?: "en" | "fr" } = {},
  ) => {
    const data = dataWithPhone(over.phone ?? "(519) 555-0142", over.language ?? "en");
    return {
      ...data,
      company: { ...data.company, street: over.street ?? data.company.street, hstNumber },
    };
  };

  it("shows the number after the phone and before the Bill To block", () => {
    const html = render(withHst("123456789RT0001"));
    expect(html).toContain("HST: 123456789RT0001");
    expect(html.indexOf("(519) 555-0142")).toBeLessThan(html.indexOf("HST: 123456789RT0001"));
    expect(html.indexOf("HST: 123456789RT0001")).toBeLessThan(html.indexOf("Bill To"));
  });

  it("follows the address when the office has no phone", () => {
    const html = render(withHst("123456789RT0001", { phone: "" }));
    expect(html).not.toContain("P:");
    expect(html.indexOf("2454 Nixon Road")).toBeLessThan(html.indexOf("HST: 123456789RT0001"));
    expect(html.indexOf("HST: 123456789RT0001")).toBeLessThan(html.indexOf("Bill To"));
  });

  it("follows the company name when the office has neither a phone nor an address", () => {
    const html = render(withHst("123456789RT0001", { phone: "", street: "" }));
    expect(html.indexOf("Bleacher Rentals")).toBeLessThan(html.indexOf("HST: 123456789RT0001"));
    expect(html.indexOf("HST: 123456789RT0001")).toBeLessThan(html.indexOf("Bill To"));
  });

  it("reads the same on a French document", () => {
    const html = render(withHst("123456789RT0001", { language: "fr" }));
    expect(html).toContain("HST: 123456789RT0001");
    expect(html.indexOf("T : (519) 555-0142")).toBeLessThan(html.indexOf("HST: 123456789RT0001"));
  });

  it("draws nothing when there is no number", () => {
    expect(render(withHst(null))).not.toContain("HST");
  });
});

// Ticket: the invoice PDF shows the remaining balance and the payment history like the customer's
// Pay Invoice tab.
describe("QuotePdfDocument remaining balance and payment history", () => {
  const sample = dataWithPhone("");
  const invoice = { ...sample, status: "booked" };
  const payment = {
    id: "p1",
    date: "2026-01-02T10:00:00Z",
    amountCents: 25000,
    currency: "USD",
    method: "card",
    status: "succeeded",
    receiptUrl: "https://pay.stripe.com/receipts/1",
  };
  const partlyPaid = {
    ...invoice,
    paidCents: 25000,
    remainingCents: 75000,
    payments: [payment],
  };

  it("shows total paid and the remaining balance after the grand total", () => {
    const html = render(partlyPaid);
    expect(html).toContain("Total Paid");
    expect(html).toContain("$250.00");
    expect(html).toContain("Remaining Balance");
    expect(html).toContain("$750.00");
    expect(html.indexOf("TOTAL")).toBeLessThan(html.indexOf("Remaining Balance"));
  });

  it("lists each payment with its date, amount, method and status", () => {
    const html = render(partlyPaid);
    expect(html).toContain("Payment History");
    // The balance sits with the totals; the rows that explain it follow the schedule.
    expect(html.indexOf("Remaining Balance")).toBeLessThan(html.indexOf("Payment History"));
    expect(html.indexOf("Payment Schedule")).toBeLessThan(html.indexOf("Payment History"));
    for (const text of ["Date", "Amount", "Method", "Status", "card", "succeeded"]) {
      expect(html, text).toContain(text);
    }
  });

  it("links a payment to its receipt", () => {
    const html = render({ ...partlyPaid, publicUrl: "" });
    expect([...html.matchAll(/<a href="([^"]*)">/g)].map((m) => m[1])).toEqual([
      "https://pay.stripe.com/receipts/1",
    ]);
  });

  it("does not link a receipt that is not a web address", () => {
    const html = render({
      ...partlyPaid,
      publicUrl: "",
      payments: [{ ...payment, receiptUrl: "javascript:alert(1)" }],
    });
    expect(html).not.toContain("<a ");
  });

  it("says no payments were recorded on an invoice nobody has paid yet", () => {
    const html = render({ ...invoice, paidCents: 0, remainingCents: 100000, payments: [] });
    expect(html).toContain("Remaining Balance");
    expect(html).toContain("$1,000.00");
    expect(html).toContain("No payments recorded yet.");
  });

  it("stays off a quote that has no payments", () => {
    const html = render({
      ...sample,
      status: "quoted",
      paidCents: 0,
      remainingCents: 100000,
      payments: [],
    });
    expect(html).not.toContain("Remaining Balance");
    expect(html).not.toContain("Payment History");
  });

  it("is in French on a French document", () => {
    const html = render({ ...partlyPaid, language: "fr" });
    expect(html).toContain("Solde restant");
    expect(html).toContain("Historique des paiements");
    expect(html).toContain("Total payé");
    expect(html).toContain("carte");
    expect(html).toContain("réussi");
  });

  it("writes each payment in its own currency", () => {
    const html = render({ ...partlyPaid, payments: [{ ...payment, currency: "CAD" }] });
    expect(html).toContain("C$250.00");
  });
});
