import { describe, expect, it } from "vitest";
import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import { roiEventCurrency } from "./roiEventCurrency";

// docs/specs/accountant-roi-08-revenue-by-event-start.md §1 (R25), D48 and E35: the sales office of
// an event decides its currency; with no office the province of its address does.

const offices = new Map<string, Currency>([
  ["office-us", "USD"],
  ["office-ca", "CAD"],
]);

const of = (salesOffice: string | null, province: string | null, map = offices) =>
  roiEventCurrency({ sales_office_uuid: salesOffice, address_state_province: province }, map);

describe("roiEventCurrency: an event with a sales office", () => {
  it("is the currency of the office", () => {
    expect(of("office-ca", null)).toBe("CAD");
    expect(of("office-us", null)).toBe("USD");
  });

  it("the office wins over the address: an office in USD with an address in Ontario is USD", () => {
    expect(of("office-us", "Ontario")).toBe("USD");
  });

  it("the office wins the other way too: an office in CAD with an address in Texas is CAD", () => {
    expect(of("office-ca", "Texas")).toBe("CAD");
  });

  it("an office that is not in the list is USD, as pickEventCurrency says, whatever the address", () => {
    expect(of("office-gone", "Ontario")).toBe("USD");
    expect(of("office-ca", "Ontario", new Map())).toBe("USD");
  });
});

describe("roiEventCurrency: an event with no sales office (D48)", () => {
  it.each(["Ontario", "Québec", "Quebec", "ON", "Nova Scotia", "Newfoundland and Labrador"])(
    "a Canadian province, %s, is CAD",
    (province) => {
      expect(of(null, province)).toBe("CAD");
    },
  );

  it("every province and territory is Canadian, not only Ontario and Québec", () => {
    for (const province of [
      "Alberta",
      "British Columbia",
      "Manitoba",
      "New Brunswick",
      "Prince Edward Island",
      "Saskatchewan",
      "Northwest Territories",
      "Nunavut",
      "Yukon",
    ]) {
      expect(of(null, province)).toBe("CAD");
    }
  });

  it("a province written in any case, or with spaces around it, is still Canadian", () => {
    expect(of(null, "ontario")).toBe("CAD");
    expect(of(null, "  Ontario  ")).toBe("CAD");
  });

  it.each(["Texas", "Florida", "New York", "District of Columbia"])(
    "a state, %s, is USD",
    (state) => {
      expect(of(null, state)).toBe("USD");
    },
  );

  it("no address, a blank province and a province nobody knows are USD", () => {
    expect(of(null, null)).toBe("USD");
    expect(of(null, "")).toBe("USD");
    expect(of(null, "   ")).toBe("USD");
    expect(of(null, "Atlantis")).toBe("USD");
  });

  it("an empty string is no office: the address decides", () => {
    expect(of("", "Ontario")).toBe("CAD");
  });
});
