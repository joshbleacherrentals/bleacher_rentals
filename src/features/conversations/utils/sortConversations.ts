/**
 * The chat list's order, as in Messenger: the chat with the newest message from anyone first.
 * Unread chats are not lifted to the top; they show in bold where they are, so opening one does not
 * move it. Ties (the same timestamp) keep the order they came in.
 */
export function sortConversationsByLatestMessage<T extends { latestMessageAt: string }>(
  conversations: T[],
): T[] {
  return [...conversations].sort((a, b) => b.latestMessageAt.localeCompare(a.latestMessageAt));
}
