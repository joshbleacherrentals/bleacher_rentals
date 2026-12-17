// Spec: docs/specs/conversations-01-internal-chat.md §5.

export { eventConversationId } from "./ids";

/** What a conversation belongs to. Spec 02 adds "backlog". */
export type ConversationKind = "event";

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
