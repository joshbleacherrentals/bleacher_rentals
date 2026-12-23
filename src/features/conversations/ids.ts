/** SHA-256 of a text, shaped as an RFC 9562 version 8 (custom) uuid: the same text, the same id. */
async function uuidFromText(text: string): Promise<string> {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
  ).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * The id of a user's typing-indicator row in a conversation: derived from the two ids, so every
 * device and tab writes the same row. `ConversationTypingIndicators` is unique on
 * (conversation_uuid, user_uuid), and PowerSync uploads upsert on `id`, so a random id per device
 * clashed (23505) whenever two inserts raced; the same id merges instead.
 */
export function typingIndicatorId(conversationUuid: string, userUuid: string): Promise<string> {
  return uuidFromText(`typing:${conversationUuid}:${userUuid}`);
}

/**
 * The id of a user's reaction row, for the same reason: `ConversationMessageReactions` is unique on
 * (message_id, user_uuid, emoji).
 */
export function messageReactionId(
  messageId: string,
  userUuid: string,
  emoji: string,
): Promise<string> {
  return uuidFromText(`reaction:${messageId}:${userUuid}:${emoji}`);
}
