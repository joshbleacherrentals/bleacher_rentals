import { describe, it, expect } from "vitest";
import { buildSenderLine } from "./senderLine";

const ontario = {
  name: "Bleacher Rentals",
  street: "2454 Nixon Road, Simcoe, ON, Canada",
  zip: "N3Y 4K6",
  phone: "800-436-0416",
};
const florida = {
  name: "Bleacher Rentals Florida LLC",
  street: "7901 4th Street North, St. Petersburg, FL, USA",
  zip: "33702",
  phone: "",
};

describe("buildSenderLine", () => {
  it("prints name, address, phone and website for Ontario", () => {
    expect(buildSenderLine(ontario)).toBe(
      "Bleacher Rentals, 2454 Nixon Road, Simcoe, ON, Canada, N3Y 4K6 · 800-436-0416 · bleacherrentals.com",
    );
  });

  it("omits an empty phone for Florida", () => {
    expect(buildSenderLine(florida)).toBe(
      "Bleacher Rentals Florida LLC, 7901 4th Street North, St. Petersburg, FL, USA, 33702 · bleacherrentals.com",
    );
  });

  it("prints the phone exactly as stored", () => {
    expect(buildSenderLine({ ...ontario, phone: "1-800-436-0416" })).toContain(
      " · 1-800-436-0416 · ",
    );
  });

  it("falls back to the name and website when there is no office address", () => {
    expect(buildSenderLine({ name: "Bleacher Rentals", street: "", zip: "", phone: "" })).toBe(
      "Bleacher Rentals · bleacherrentals.com",
    );
  });

  it("omits a blank zip and a blank street", () => {
    expect(buildSenderLine({ ...ontario, zip: "" })).toBe(
      "Bleacher Rentals, 2454 Nixon Road, Simcoe, ON, Canada · 800-436-0416 · bleacherrentals.com",
    );
    expect(buildSenderLine({ ...ontario, street: "", zip: "" })).toBe(
      "Bleacher Rentals · 800-436-0416 · bleacherrentals.com",
    );
  });

  it("starts with the address when the name is blank", () => {
    expect(buildSenderLine({ ...ontario, name: "  " })).toBe(
      "2454 Nixon Road, Simcoe, ON, Canada, N3Y 4K6 · 800-436-0416 · bleacherrentals.com",
    );
  });

  it("is never empty: the website is always last", () => {
    const line = buildSenderLine({ name: "", street: "", zip: "", phone: "" });
    expect(line).toBe("bleacherrentals.com");
    expect(line).not.toMatch(/·\s*·/);
  });
});
