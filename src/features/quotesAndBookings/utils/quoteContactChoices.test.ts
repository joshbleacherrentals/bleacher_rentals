import { describe, expect, it } from "vitest";
import { quoteContactChoices } from "./quoteContactChoices";

const jane = { id: "c1", firstName: "Jane", lastName: "Smith" };
const bob = { id: "c2", firstName: "Bob", lastName: null };

describe("quoteContactChoices", () => {
  it("offers the main contact, then the finance contact", () => {
    expect(quoteContactChoices(jane, bob)).toEqual([
      { key: "main", contactUuid: "c1", label: "Main · Jane Smith" },
      { key: "finance", contactUuid: "c2", label: "Finance · Bob" },
    ]);
  });

  it("gives one button to a person who is both", () => {
    expect(quoteContactChoices(jane, jane)).toEqual([
      { key: "main", contactUuid: "c1", label: "Main & finance · Jane Smith" },
    ]);
  });

  it("offers only the contacts the quote has", () => {
    expect(quoteContactChoices(null, bob).map((c) => c.key)).toEqual(["finance"]);
    expect(quoteContactChoices(jane, null).map((c) => c.key)).toEqual(["main"]);
    expect(quoteContactChoices(null, null)).toEqual([]);
  });

  it("still labels a contact with no name", () => {
    expect(quoteContactChoices({ id: "c3", firstName: " ", lastName: null }, null)[0].label).toBe(
      "Main · No name",
    );
  });
});
