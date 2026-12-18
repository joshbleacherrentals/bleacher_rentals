import type { ConversationKind } from "../types";

/** What the Messages → Internal list shows: every kind together, or one. */
export type ConversationTopic = "all" | ConversationKind;

/** The conversations of a topic, in the order given. */
export function conversationsOfTopic<T extends { kind: ConversationKind }>(
  conversations: T[],
  topic: ConversationTopic,
): T[] {
  return topic === "all" ? conversations : conversations.filter((c) => c.kind === topic);
}

/** Whether a topic holds an unread chat, for the dot on its rail icon. */
export function topicHasUnread<T extends { kind: ConversationKind; hasUnread: boolean }>(
  conversations: T[],
  topic: ConversationTopic,
): boolean {
  return conversationsOfTopic(conversations, topic).some((c) => c.hasUnread);
}
