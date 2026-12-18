// Spec: docs/specs/conversations-01-internal-chat.md §5.

/** What a conversation belongs to: an event, or a backlog / roadmap ticket (spec 01 §10). */
export type ConversationKind = "event" | "backlog";

/**
 * Enough to find a conversation and to create it locally when it is not there yet: its id and
 * what it belongs to. Every write that may be the first one in a conversation takes this, so the
 * chat never has to know where the id came from. Build one with the kind's helper, e.g.
 * `eventConversation(eventUuid)` in `kinds/event.ts`.
 */
export interface ConversationRef {
  id: string;
  kind: ConversationKind;
}

export interface Conversation {
  id: string;
  kind: ConversationKind;
  /** Conversations are never deleted, not even softly (D5). */
  createdAt: string;
}

export interface ConversationMessage {
  id: string;
  conversationUuid: string;
  userUuid: string;
  body: string;
  isSystem: boolean;
  replyToMessageId: string | null;
  editedAt: string | null;
  /** Set when the message is soft-deleted (D5); messages are never removed. */
  deletedAt: string | null;
  createdAt: string;
}
