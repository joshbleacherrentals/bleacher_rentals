import { describe, it, expect } from "vitest";
import { formatAddressLine, hasUnselectedAddressText } from "./AddressAutoComplete";

describe("hasUnselectedAddressText", () => {
  const saved = "3794 Hamilton Road, LaGrange, Georgia, 30241";

  it("is false while the field still shows the chosen address", () => {
    expect(hasUnselectedAddressText(saved, saved)).toBe(false);
  });

  it("is true when the user typed something that was not picked from the list", () => {
    expect(hasUnselectedAddressText("Storage Yard 55 Warehouse Rd", saved)).toBe(true);
  });

  it("is true when typed text is added to a field that had no address", () => {
    expect(hasUnselectedAddressText("Our yard", "")).toBe(true);
  });

  it("is false for an empty field — leaving the address blank is allowed", () => {
    expect(hasUnselectedAddressText("", saved)).toBe(false);
    expect(hasUnselectedAddressText("   ", "")).toBe(false);
  });

  it("ignores surrounding spaces", () => {
    expect(hasUnselectedAddressText(`  ${saved} `, saved)).toBe(false);
  });
});

describe("formatAddressLine", () => {
  it("joins street, city, state, and postal code with commas", () => {
    expect(
      formatAddressLine({
        street: "195226 Allen Street",
        city: "Springfield",
        state: "IL",
        postalCode: "62701",
      }),
    ).toBe("195226 Allen Street, Springfield, IL, 62701");
  });

  it("skips blank fields rather than leaving stray commas", () => {
    expect(formatAddressLine({ street: "1 Main St", city: "", state: "ON", postalCode: "" })).toBe(
      "1 Main St, ON",
    );
  });

  it("returns an empty string when nothing is set", () => {
    expect(formatAddressLine({})).toBe("");
  });
});
