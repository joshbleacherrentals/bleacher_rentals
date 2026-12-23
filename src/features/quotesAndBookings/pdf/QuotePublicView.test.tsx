import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QuotePublicView } from "./QuotePublicView";
import type { QuoteDocumentData } from "./quoteDocumentData";
import type { QuoteLanguage } from "./quoteLanguage";

// fr-CA groups thousands and precedes the dollar sign with a no-break space.
const NBSP = "\u00A0";

function quote(language: QuoteLanguage): QuoteDocumentData {
  return {
    eventId: "evt-1",
    quoteNumber: "INV-1042",
    quoteDate: "2026-01-05",
    validUntil: "2026-02-05",
    status: "quoted",
    currency: "CAD",
    language,
    company: {
      name: "Bleacher Rentals",
      street: "12 Main St",
      city: "Montreal",
      state: "QC",
      zip: "H2X 1Y4",
      phone: "555-0100",
      email: "office@bleacherrentals.com",
      website: "www.BleacherRentals.com",
      paymentInfo: null,
      hstNumber: null,
    },
    contact: { name: "Marie Tremblay", email: "marie@example.com", phone: "555-0199" },
    customerCompany: null,
    poNumber: "PO-77",
    venue: {
      name: "Festival de Jazz",
      street: "500 Rue Sainte-Catherine",
      city: "Montreal",
      state: "QC",
      zip: "H3B 1B7",
    },
    dates: { eventStart: "2026-01-18", eventEnd: "2026-01-19" },
    lineItems: [
      {
        label: "Bleacher 15 row",
        description: "Delivered",
        qty: 2,
        unitPrice: 50000,
        total: 100000,
      },
    ],
    subtotalCents: 100000,
    discountsCents: -10000,
    taxPercent: 5,
    taxAmountCents: 4500,
    totalCents: 94500,
    paidCents: 0,
    remainingCents: 94500,
    payments: [],
    paymentSchedule: [
      {
        id: "pi-1",
        dueDate: "2026-01-10",
        amountCents: 47250,
        status: "unpaid",
        allocatedCents: 0,
      },
      {
        id: "pi-2",
        dueDate: "2026-01-25",
        amountCents: 47250,
        status: "unpaid",
        allocatedCents: 0,
      },
    ],
    clientNotes: "Merci!",
    internalNotes: "",
    publicUrl: "https://app.example.com/quote/evt-1",
    accountManager: "Josh R",
    accountManagerEmail: "josh@example.com",
    termsAndConditionsUuid: null,
    termsHtml: null,
    contractSignature: null,
    contentHash: "hash",
    contractHash: "chash",
  };
}

const signature = { signerName: "Marie Tremblay", signedAt: "2026-01-10T15:00:00.000Z" };

// Invoice by default: a booked event reads as an invoice, anything else is still a quote.
const render = (language: QuoteLanguage, invoice = true) =>
  renderToStaticMarkup(
    <QuotePublicView
      data={{
        ...quote(language),
        status: invoice ? "booked" : "quoted",
        contractSignature: invoice ? signature : null,
      }}
    />,
  );

describe("QuotePublicView — quote until the event is booked", () => {
  it("says Quote everywhere until the event is booked", () => {
    const html = render("en", false);
    expect(html).toContain("QUOTE");
    expect(html).toContain("Quote #INV-1042");
    expect(html).toContain("Memo: Quote #INV-1042");
    expect(html).not.toContain("INVOICE");
    expect(html).not.toContain("Invoice #");
  });

  it("says Devis in French until the event is booked", () => {
    const html = render("fr", false);
    expect(html).toContain("DEVIS");
    expect(html).toContain("Devis nº INV-1042");
    expect(html).not.toContain("FACTURE");
  });
});

describe("QuotePublicView — English (regression guard)", () => {
  const html = render("en");

  it("renders the labels it always has", () => {
    for (const label of [
      "Event Information",
      "INVOICE",
      "Rental Items",
      "Description",
      "Subtotal",
      "Subtotal After Discount",
      "Remaining Balance",
      "Download PDF",
    ]) {
      expect(html).toContain(label);
    }
  });

  it("renders English dates and money in the original format", () => {
    // This quote is Canadian, so every amount on it carries the C$ marker —
    // an unmarked "$1,000.00" would read as a US price a third cheaper.
    expect(html).toContain("C$1,000.00");
    expect(html).not.toMatch(/[^C]\$1,000\.00/);
    expect(html).toContain("Sunday, Jan 18 - Monday, Jan 19, 2026");
    expect(html).toContain("Tax (5%)");
    expect(html).toContain("Invoice #INV-1042");
  });

  it("shows the office's own payment info under the cheque details", () => {
    const withInfo = renderToStaticMarkup(
      <QuotePublicView
        data={{
          ...quote("en"),
          company: {
            ...quote("en").company,
            paymentInfo: "e-transfers to payments@bleacherrentals.com",
          },
        }}
      />,
    );
    expect(withInfo).toContain("e-transfers to payments@bleacherrentals.com");
  });

  it("shows no e-transfer line when the office has no payment info", () => {
    expect(html.toLowerCase()).not.toContain("transfer");
  });
});

describe("QuotePublicView — customer company", () => {
  it("does not render a company block when the contact has no company", () => {
    const html = render("en");
    expect(html).not.toContain(">Company<");
  });

  it("renders the customer's company name and address when present", () => {
    const data = quote("en");
    data.customerCompany = { name: "Acme Events Inc.", address: "12 Main St, Montreal, QC" };
    const html = renderToStaticMarkup(<QuotePublicView data={data} />);
    expect(html).toContain(">Company<");
    expect(html).toContain("Acme Events Inc.");
    expect(html).toContain("12 Main St, Montreal, QC");
  });

  it("renders the company name without an address line when the address is empty", () => {
    const data = quote("en");
    data.customerCompany = { name: "Acme Events Inc.", address: "" };
    const html = renderToStaticMarkup(<QuotePublicView data={data} />);
    expect(html).toContain("Acme Events Inc.");
  });
});

describe("QuotePublicView — French", () => {
  const html = render("fr");

  it("renders the labels in French", () => {
    for (const label of [
      "Renseignements sur l&#x27;événement",
      "FACTURE",
      "Articles en location",
      "Sous-total",
      "Sous-total après rabais",
      "Solde restant",
      "Télécharger le PDF",
    ]) {
      expect(html).toContain(label);
    }
  });

  it("renders fr-CA dates and money", () => {
    expect(html).toContain(`1${NBSP}000,00${NBSP}$${NBSP}CA`);
    expect(html).toContain("dimanche 18 janv. - lundi 19 janv. 2026");
    expect(html).toContain("Taxes (5 %)");
  });

  it("shows the office's payment info exactly as typed — it is not translated", () => {
    const withInfo = renderToStaticMarkup(
      <QuotePublicView
        data={{
          ...quote("fr"),
          company: { ...quote("fr").company, paymentInfo: "Virements Interac à payments@x.com" },
        }}
      />,
    );
    expect(withInfo).toContain("Virements Interac à payments@x.com");
  });

  it("leaves no English chrome behind", () => {
    for (const englishOnly of ["Event Information", "Rental Items", "Download PDF", "INVOICE"]) {
      expect(html).not.toContain(englishOnly);
    }
  });

  it("does not translate customer data — names, notes and the invoice number are verbatim", () => {
    expect(html).toContain("Marie Tremblay");
    expect(html).toContain("Festival de Jazz");
    expect(html).toContain("Merci!");
    expect(html).toContain("INV-1042");
  });
});

describe("QuotePublicView — line item description", () => {
  it("shows a bleacher's saved description with its paragraphs and bullet lines", () => {
    const data = quote("en");
    data.lineItems[0].description = "Seats 300.\n\nIncludes:\n- guard rails";
    const html = renderToStaticMarkup(<QuotePublicView data={data} />);
    expect(html).toMatch(
      /<span class="[^"]*whitespace-pre-line[^"]*">Seats 300\.\n\nIncludes:\n- guard rails<\/span>/,
    );
  });

  it("shows no description block when the line item has none", () => {
    const data = quote("en");
    data.lineItems[0].description = "";
    const html = renderToStaticMarkup(<QuotePublicView data={data} />);
    expect(html).toContain('<span class="font-medium">Bleacher 15 row</span></td>');
  });
});

// Invoice 958614718: the deposit was in, and the page still read "Due Now" and the full balance.
describe("QuotePublicView: what was paid", () => {
  const page = (
    amounts: [paid: number, remaining: number],
    schedule: [first: number, second: number],
    language: QuoteLanguage = "en",
  ) => {
    const data = quote(language);
    const [paidCents, remainingCents] = amounts;
    return renderToStaticMarkup(
      <QuotePublicView
        data={{
          ...data,
          status: "booked",
          paidCents,
          remainingCents,
          paymentSchedule: data.paymentSchedule.map((p, i) => ({
            ...p,
            allocatedCents: schedule[i],
            status: schedule[i] === 0 ? "unpaid" : schedule[i] < p.amountCents ? "partial" : "paid",
          })),
        }}
      />,
    );
  };
  const text = (html: string) => html.replace(/<[^>]+>/g, "|").replace(/\|+/g, "|");

  it("drops a paid deposit from what is due and takes it off the balance", () => {
    const out = text(page([47250, 47250], [47250, 0]));
    expect(out).not.toContain("Due Now");
    expect(out).toContain("Total Paid|-C$472.50");
    expect(out).toContain("Final Due on Jan 25, 2026|C$472.50");
    expect(out).toContain("Remaining Balance|C$472.50");
  });

  it("asks only for the missing part of a part-paid deposit", () => {
    const out = text(page([20000, 74500], [20000, 0]));
    expect(out).toContain("Due Now|C$272.50");
    expect(out).toContain("Remaining Balance|C$745.00");
  });

  it("owes nothing once everything is paid", () => {
    const out = text(page([94500, 0], [47250, 47250]));
    expect(out).not.toContain("Due ");
    expect(out).toContain("Remaining Balance|C$0.00");
    expect(out).not.toContain("convenience fees");
  });

  it("says nothing about payments before the first one", () => {
    const out = text(page([0, 94500], [0, 0]));
    expect(out).not.toContain("Total Paid");
    expect(out).toContain("Due Now|C$472.50");
    expect(out).toContain("Remaining Balance|C$945.00");
  });
});

describe("QuotePublicView: the next-step button", () => {
  const html = (cta?: { kind: "approve" | "pay" | "paid" }, language: QuoteLanguage = "en") =>
    renderToStaticMarkup(
      <QuotePublicView
        data={{ ...quote(language), status: "quoted", contractSignature: null }}
        cta={cta && { ...cta, onClick: () => {} }}
      />,
    );

  const count = (markup: string, needle: string) => markup.split(needle).length - 1;

  it("shows no button or note without one, as the sales office preview and the invoice frame do", () => {
    const markup = html();
    expect(markup).not.toContain("quote-cta");
    expect(markup).not.toContain("quote-paid-note");
  });

  it("puts the Approve Quote button in the header and again under the totals, desktop only", () => {
    const markup = html({ kind: "approve" });
    expect(count(markup, 'data-testid="quote-cta"')).toBe(2);
    expect(count(markup, ">Approve Quote<")).toBe(2);
    // Hidden below the sm breakpoint: a phone gets the sticky bar from the tabs instead.
    expect(count(markup, "hidden sm:block")).toBe(2);
  });

  it("says Pay Invoice when asking for payment", () => {
    const markup = html({ kind: "pay" });
    expect(count(markup, ">Pay Invoice<")).toBe(2);
    expect(markup).not.toContain("Approve Quote");
  });

  it("shows a paid in full note, not a button", () => {
    const markup = html({ kind: "paid" });
    expect(markup).toContain('data-testid="quote-paid-note"');
    expect(markup).toContain("Paid in Full");
    expect(markup).not.toContain('data-testid="quote-cta"');
  });

  it("says until when nothing is due, instead of a button", () => {
    const upToDate = (language: QuoteLanguage) =>
      renderToStaticMarkup(
        <QuotePublicView
          data={quote(language)}
          cta={{ kind: "upToDate", nextDueDate: "2027-02-18", onClick: () => {} }}
        />,
      );
    expect(upToDate("en")).toContain("Nothing due until Feb 18, 2027");
    expect(upToDate("fr")).toContain("Rien à payer avant le");
    expect(upToDate("en")).not.toContain('data-testid="quote-cta"');
  });

  it("is in French for a French contact", () => {
    expect(html({ kind: "approve" }, "fr")).toContain(">Approuver le devis<");
    expect(html({ kind: "paid" }, "fr")).toContain("Payé en totalité");
  });
});

// docs/specs/sales-office-hst-number.md §5, §9: the office's HST number in the page header.
describe("QuotePublicView — HST number", () => {
  const withHst = (language: QuoteLanguage, hstNumber: string | null): QuoteDocumentData => {
    const data = quote(language);
    return { ...data, company: { ...data.company, hstNumber } };
  };
  const page = (data: QuoteDocumentData) => renderToStaticMarkup(<QuotePublicView data={data} />);

  it("sits between the phone and the email", () => {
    const out = page(withHst("en", "123456789RT0001"));
    expect(out).toContain("HST: 123456789RT0001");
    expect(out.indexOf("P: 555-0100")).toBeLessThan(out.indexOf("HST: 123456789RT0001"));
    expect(out.indexOf("HST: 123456789RT0001")).toBeLessThan(
      out.indexOf("office@bleacherrentals.com"),
    );
  });

  it("reads the same in French", () => {
    const out = page(withHst("fr", "123456789RT0001"));
    expect(out).toContain("HST: 123456789RT0001");
    expect(out.indexOf("T : 555-0100")).toBeLessThan(out.indexOf("HST: 123456789RT0001"));
  });

  it("is absent when there is no number", () => {
    expect(page(withHst("en", null))).not.toContain("HST");
    expect(page(withHst("fr", null))).not.toContain("HST");
  });
});
