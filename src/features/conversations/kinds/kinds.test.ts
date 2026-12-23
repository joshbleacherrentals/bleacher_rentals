import { describe, expect, it } from "vitest";
import { chatName, conversationKinds } from ".";

describe("conversationKinds", () => {
  it.each(Object.values(conversationKinds))("$kind has a label for its parent", (kind) => {
    expect(kind.parentLabel.trim()).not.toBe("");
  });
});

describe("chatName", () => {
  it("says what the chat belongs to before its title", () => {
    expect(chatName("backlog", "Fix the login")).toBe("Ticket: Fix the login");
    expect(chatName("event", "Spring Fair")).toBe("Event: Spring Fair");
  });
});
