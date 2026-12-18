import type { WebRole } from "./determineAccess";

/**
 * "Can this user do X in the internal chat?" — the one place that answers it, as
 * `getQuotesBookingsCapabilities` is for the quote card. The chat pages, the Messages tab, the bell
 * and the members controls read the answers and never ask who the user is.
 *
 * Roles are additive: a user holding several gets what any of them gives. A role this function does
 * not know gets nothing. `isSubscribed` is for one event's chat: whether the user is in it.
 * docs/specs/accountant-quotes-11-accountant-internal-chat.md §3
 */
export type InternalChatCapabilities = {
  /** Opens /messages/internal, the Messages tab of a quote and the chat bell in the header. */
  useInternalChat: boolean;
  /** Posts, edits their own messages, marks read, shows typing. */
  postInChat: boolean;
  /** The Join button: anyone who uses the chat. */
  joinChat: boolean;
  /** Leave chat, from a chat the user is in. */
  leaveChat: boolean;
  /** Adds others to a chat and removes others from it, together: an admin, or anyone in the chat. */
  manageChatMembers: boolean;
};

/**
 * The roles that open the chat's screens: every web role that syncs events or backlog tickets
 * (docs/specs/conversations-01-internal-chat.md D1 and §10). The database lets every account in,
 * drivers included; the driver has no web chat yet and keeps the driver app's ticket notices.
 */
const CHAT_ROLES: readonly WebRole[] = [
  "admin",
  "account_manager",
  "accountant",
  "viewer",
  "maintainer",
  "developer",
];

export function getInternalChatCapabilities(input: {
  roles: WebRole[];
  isSubscribed: boolean;
}): InternalChatCapabilities {
  const { roles, isSubscribed } = input;

  const isAdmin = roles.includes("admin");
  const usesChat = roles.some((role) => CHAT_ROLES.includes(role));

  return {
    useInternalChat: usesChat,
    // An admin never has to join first; everyone else writes and manages members only in a chat
    // they are in (a kicked one reads only). docs/specs/conversations-01-internal-chat.md D1
    postInChat: isAdmin || (usesChat && isSubscribed),
    joinChat: usesChat,
    leaveChat: usesChat && isSubscribed,
    manageChatMembers: isAdmin || (usesChat && isSubscribed),
  };
}
