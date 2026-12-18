import { describe, expect, it } from "vitest";
import { sortConversationsByLatestMessage } from "./sortConversations";

const chat = (
  id: string,
  latestMessageAt: string,
  hasUnread = false,
  hasUnreadMention = false,
) => ({
  id,
  latestMessageAt,
  hasUnread,
  hasUnreadMention,
});

describe("sortConversationsByLatestMessage", () => {
  it("puts the chat with the newest message first", () => {
    const sorted = sortConversationsByLatestMessage([
      chat("old", "2026-12-01T10:00:00Z"),
      chat("new", "2026-12-03T10:00:00Z"),
      chat("mid", "2026-12-02T10:00:00Z"),
    ]);
    expect(sorted.map((c) => c.id)).toEqual(["new", "mid", "old"]);
  });

  it("does not lift unread chats or mentions above newer read ones", () => {
    const sorted = sortConversationsByLatestMessage([
      chat("unread-old", "2026-12-01T10:00:00Z", true),
      chat("mention-old", "2026-12-02T10:00:00Z", true, true),
      chat("read-new", "2026-12-03T10:00:00Z"),
    ]);
    expect(sorted.map((c) => c.id)).toEqual(["read-new", "mention-old", "unread-old"]);
  });

  it("keeps a chat in place when it is read: only a new message moves it", () => {
    const before = [
      chat("a", "2026-12-03T10:00:00Z", true),
      chat("b", "2026-12-02T10:00:00Z", true),
    ];
    const afterReadingB = [before[0], { ...before[1], hasUnread: false }];
    expect(sortConversationsByLatestMessage(afterReadingB).map((c) => c.id)).toEqual(
      sortConversationsByLatestMessage(before).map((c) => c.id),
    );
  });

  it("does not change the list it is given", () => {
    const list = [chat("old", "2026-12-01T10:00:00Z"), chat("new", "2026-12-03T10:00:00Z")];
    sortConversationsByLatestMessage(list);
    expect(list.map((c) => c.id)).toEqual(["old", "new"]);
  });
});
