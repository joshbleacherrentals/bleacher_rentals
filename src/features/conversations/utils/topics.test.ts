import { describe, expect, it } from "vitest";
import { conversationsOfTopic, topicHasUnread } from "./topics";

const list = [
  { id: "e1", kind: "event" as const, hasUnread: false },
  { id: "b1", kind: "backlog" as const, hasUnread: true },
  { id: "e2", kind: "event" as const, hasUnread: false },
];

describe("conversationsOfTopic", () => {
  it("All shows every kind, in the order given", () => {
    expect(conversationsOfTopic(list, "all").map((c) => c.id)).toEqual(["e1", "b1", "e2"]);
  });

  it("a topic shows only its kind", () => {
    expect(conversationsOfTopic(list, "event").map((c) => c.id)).toEqual(["e1", "e2"]);
    expect(conversationsOfTopic(list, "backlog").map((c) => c.id)).toEqual(["b1"]);
  });
});

describe("topicHasUnread", () => {
  it("is true for a topic holding an unread chat, and for All", () => {
    expect(topicHasUnread(list, "backlog")).toBe(true);
    expect(topicHasUnread(list, "all")).toBe(true);
  });

  it("is false for a topic whose chats are all read", () => {
    expect(topicHasUnread(list, "event")).toBe(false);
  });
});
