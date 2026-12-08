import { describe, expect, it } from "vitest";
import { queryChoiceFrom, queryChoiceHref } from "./useQueryChoice";

const TABS = ["emails", "calls", "texts"] as const;

describe("a choice kept in the URL", () => {
  it("reads the choice the URL names, and the fallback otherwise", () => {
    expect(queryChoiceFrom("tab=texts", "tab", TABS, "emails")).toBe("texts");
    expect(queryChoiceFrom("", "tab", TABS, "emails")).toBe("emails");
    expect(queryChoiceFrom("tab=nonsense", "tab", TABS, "emails")).toBe("emails");
    expect(queryChoiceFrom("tab=messages&activity=calls", "activity", TABS, "emails")).toBe(
      "calls",
    );
  });

  it("writes the choice and keeps the rest of the query; the fallback leaves no key", () => {
    expect(queryChoiceHref("/contacts/c1", "x=1", "tab", "calls", "emails")).toBe(
      "/contacts/c1?x=1&tab=calls",
    );
    expect(queryChoiceHref("/contacts/c1", "tab=calls", "tab", "emails", "emails")).toBe(
      "/contacts/c1",
    );
    expect(queryChoiceHref("/q/1", "tab=messages", "activity", "texts", "emails")).toBe(
      "/q/1?tab=messages&activity=texts",
    );
  });
});
