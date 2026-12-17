/**
 * The conversation of an event always has the event's own id, so `Events.conversation_uuid`
 * equals `Events.id` (docs/specs/conversations-01-internal-chat.md, O2). Two offline devices that
 * open the chat on the same new event therefore create the same conversation, and PowerSync's
 * upserts merge them instead of one device's messages ending up in an unreachable conversation.
 */
export function eventConversationId(eventUuid: string): string {
  return eventUuid;
}

/**
 * The id of a user's typing-indicator row in a conversation: derived from the two ids, so every
 * device and tab writes the same row. `ConversationTypingIndicators` is unique on
 * (conversation_uuid, user_uuid), and PowerSync uploads upsert on `id`, so a random id per device
 * clashed (23505) whenever two inserts raced; the same id merges instead.
 *
 * SHA-256 of the pair, shaped as an RFC 9562 version 8 (custom) uuid.
 */
export async function typingIndicatorId(conversationUuid: string, userUuid: string) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(`typing:${conversationUuid}:${userUuid}`),
    ),
  ).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
