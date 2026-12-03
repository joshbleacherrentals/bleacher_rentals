import { beforeEach, expect, it, vi } from "vitest";
const { tables, queried } = vi.hoisted(() => ({
  tables: {} as Record<string, unknown>,
  // Every table the builder asked the database for, in order.
  queried: [] as string[],
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: (table: string) => {
      queried.push(table);
      const result = () => ({ data: tables[table] ?? [], error: null });
      const chain: any = {
        select: () => chain,
        eq: () => chain,
        is: () => chain,
        order: () => chain,
        single: async () => result(),
        maybeSingle: async () => result(),
        then: (resolve: (r: unknown) => void) => resolve(result()),
      };
      return chain;
    },
  }),
}));
import { buildQuoteDocumentData } from "./quoteDocumentData";
beforeEach(() => {
  queried.length = 0;
  tables.Events = {
    id: "event",
    event_name: "Quote",
    tax_percent: 0,
    tax_amount_cents: 0,
    sales_office_uuid: "office",
  };
  tables.EventLineItems = [{ header: "Rental", quantity: 1, value_cents: 100000, currency: "USD" }];
  tables.PaymentInstallments = [];
  tables.PaymentHistory = [];
});
it("carries the office's payment info from the database onto the customer's quote", async () => {
  tables.SalesOffices = {
    name: "Texas",
    phone: null,
    payment_info: "  ACH to Bleacher Rentals TX\nRouting 123  ",
    Addresses: { street: "1 Main St", city: "Dallas", state_province: "TX", zip_postal: "75001" },
  };
  const doc = await buildQuoteDocumentData("event", "https://example.com");
  expect(doc?.company.paymentInfo).toBe("ACH to Bleacher Rentals TX\nRouting 123");
});
it("treats a blank payment info as none, so the quote shows no payment line", async () => {
  tables.SalesOffices = { name: "Ontario", phone: null, payment_info: "   ", Addresses: null };
  const doc = await buildQuoteDocumentData("event", "https://example.com");
  expect(doc?.company.paymentInfo).toBeNull();
});

// docs/specs/sales-office-hst-number.md §4, §6, §9: the HST number reaches the document only on a
// CAD quote, and no query is added for it.
const canadianOffice = (hst: string | null) => ({
  name: "Ontario",
  phone: "(519) 555-0142",
  payment_info: null,
  hst_number: hst,
  quickbook_uuid: "conn",
  address_uuid: "addr",
  Addresses: {
    street: "2454 Nixon Road",
    city: "Brantford",
    state_province: "ON",
    zip_postal: "N3Y 4K6",
  },
});

it("prints the office's HST number on a quote in CAD", async () => {
  tables.SalesOffices = canadianOffice("123456789RT0001");
  tables.QboConnections = { currency: "CAD" };
  const doc = await buildQuoteDocumentData("event", "https://example.com");
  expect(doc?.currency).toBe("CAD");
  expect(doc?.company.hstNumber).toBe("123456789RT0001");
});

it("has no HST number on a CAD quote whose office has none", async () => {
  tables.SalesOffices = canadianOffice(null);
  tables.QboConnections = { currency: "CAD" };
  const doc = await buildQuoteDocumentData("event", "https://example.com");
  expect(doc?.company.hstNumber).toBeNull();
});

it("treats a blank number as none", async () => {
  tables.SalesOffices = canadianOffice("   ");
  tables.QboConnections = { currency: "CAD" };
  const doc = await buildQuoteDocumentData("event", "https://example.com");
  expect(doc?.company.hstNumber).toBeNull();
});

it("never puts the number on a USD quote, even when the office holds one (D1)", async () => {
  tables.SalesOffices = canadianOffice("123456789RT0001");
  tables.QboConnections = { currency: "USD" };
  const doc = await buildQuoteDocumentData("event", "https://example.com");
  expect(doc?.currency).toBe("USD");
  expect(doc?.company.hstNumber).toBeNull();
});

it("has no HST number on an event with no sales office (older events)", async () => {
  tables.Events = { ...(tables.Events as object), sales_office_uuid: null };
  tables.SalesOffices = canadianOffice("123456789RT0001");
  const doc = await buildQuoteDocumentData("event", "https://example.com");
  expect(doc?.company.hstNumber).toBeNull();
});

it("adds no query for the number: the same tables are read as before", async () => {
  tables.SalesOffices = canadianOffice("123456789RT0001");
  tables.QboConnections = { currency: "CAD" };
  await buildQuoteDocumentData("event", "https://example.com");
  // Recorded from the builder as it was before the HST number: no table is new.
  expect([...new Set(queried)].sort()).toEqual([
    "Addresses",
    "EventLineItems",
    "Events",
    "PaymentHistory",
    "PaymentInstallments",
    "QboConnections",
    "SalesOffices",
  ]);
});
