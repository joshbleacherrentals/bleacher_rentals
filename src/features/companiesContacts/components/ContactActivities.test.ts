import { describe, expect, it } from "vitest";
import { activityTabFrom, activityTabHref } from "./ContactActivities";

describe("activity tab in the URL", () => {
  it("opens the tab the URL names, and Emails otherwise", () => {
    expect(activityTabFrom("tab=texts")).toBe("texts");
    expect(activityTabFrom("")).toBe("emails");
    expect(activityTabFrom("tab=nonsense")).toBe("emails");
  });

  it("writes the tab and keeps the rest of the query; Emails leaves no ?tab", () => {
    expect(activityTabHref("/contacts/c1", "x=1", "calls")).toBe("/contacts/c1?x=1&tab=calls");
    expect(activityTabHref("/contacts/c1", "tab=calls", "emails")).toBe("/contacts/c1");
  });
});
