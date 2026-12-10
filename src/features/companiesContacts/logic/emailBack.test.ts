import { describe, expect, it } from "vitest";
import { currentLocation, emailMessageHref, quoteOfBackPath, safeBackPath } from "./emailBack";

const QUOTE = "b33f5b67-3787-4fb5-996c-82b639b4a375";

describe("emailMessageHref", () => {
  it("carries the page to go back to, encoded, and nothing when there is none", () => {
    expect(emailMessageHref("c1", "e1")).toBe("/contacts/c1/email-message/e1");
    expect(
      emailMessageHref("c1", "e1", `/quotes-bookings/${QUOTE}?tab=messages&activity=all`),
    ).toBe(
      `/contacts/c1/email-message/e1?back=%2Fquotes-bookings%2F${QUOTE}%3Ftab%3Dmessages%26activity%3Dall`,
    );
  });
});

describe("safeBackPath", () => {
  it("keeps a path of this app", () => {
    expect(safeBackPath(`/quotes-bookings/${QUOTE}?tab=messages`)).toBe(
      `/quotes-bookings/${QUOTE}?tab=messages`,
    );
    expect(safeBackPath("/contacts/c1")).toBe("/contacts/c1");
  });

  it("refuses anything that could leave the site, and nothing at all", () => {
    for (const value of [
      "https://evil.com",
      "//evil.com",
      "/\\evil.com",
      "javascript:alert(1)",
      "/a\\b",
      "/a\nb",
      "",
      null,
      undefined,
      `/${"a".repeat(1000)}`,
    ]) {
      expect(safeBackPath(value), String(value)).toBeNull();
    }
  });
});

describe("quoteOfBackPath", () => {
  it("finds the quote of a quote's page, and nothing on another page", () => {
    expect(quoteOfBackPath(`/quotes-bookings/${QUOTE}?tab=messages`)).toBe(QUOTE);
    expect(quoteOfBackPath(`/quotes-bookings/${QUOTE.toUpperCase()}`)).toBe(QUOTE);
    expect(quoteOfBackPath(`/quotes-bookings/${QUOTE}/x`)).toBeNull();
    expect(quoteOfBackPath("/contacts/c1")).toBeNull();
    expect(quoteOfBackPath(null)).toBeNull();
  });
});

describe("currentLocation", () => {
  it("is the path, with its query when there is one", () => {
    expect(currentLocation("/contacts/c1", "")).toBe("/contacts/c1");
    expect(currentLocation("/q/1", "tab=messages")).toBe("/q/1?tab=messages");
  });
});
