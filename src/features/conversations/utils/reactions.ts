import type { Kysely } from "kysely";
import type { PowerSyncDB } from "@/lib/powersync/AppSchema";

export type ReactionRow = {
  message_id: string | null;
  user_uuid: string | null;
  emoji: string | null;
  created_at: string | null;
};

/** One pill under a message: an emoji and who reacted with it, first to react first. */
export type MessageReaction = {
  emoji: string;
  userUuids: string[];
};

/** messageId → its pills, in the order each emoji was first used on that message. */
export type ReactionsByMessage = Map<string, MessageReaction[]>;

export function groupReactions(rows: readonly ReactionRow[]): ReactionsByMessage {
  // A row written on this device has "2026-12-22T…Z" and one from the server "2026-12-22 …Z", so
  // the times are compared as times, not as text.
  const time = (row: ReactionRow) => (row.created_at ? new Date(row.created_at).getTime() : 0);
  const oldestFirst = [...rows].sort((a, b) => time(a) - time(b));

  const byMessage: ReactionsByMessage = new Map();
  for (const { message_id, user_uuid, emoji } of oldestFirst) {
    if (!message_id || !user_uuid || !emoji) continue;
    const reactions = byMessage.get(message_id) ?? [];
    byMessage.set(message_id, reactions);

    const existing = reactions.find((reaction) => reaction.emoji === emoji);
    if (!existing) reactions.push({ emoji, userUuids: [user_uuid] });
    else if (!existing.userUuids.includes(user_uuid)) existing.userUuids.push(user_uuid);
  }
  return byMessage;
}

/**
 * The reactions other people left on `userUuid`'s own messages: these count as activity in the chat
 * for that user, as a message does.
 */
export function reactionsToMineQuery(db: Kysely<PowerSyncDB>, userUuid: string) {
  return db
    .selectFrom("ConversationMessageReactions as r")
    .innerJoin("ConversationMessages as m", "m.id", "r.message_id")
    .select(["m.conversation_uuid as conversation_uuid", "r.created_at as created_at"])
    .where("m.user_uuid", "=", userUuid)
    .where("m.deleted_at", "is", null)
    .where("r.user_uuid", "!=", userUuid)
    .where("r.deleted_at", "is", null)
    .compile();
}

export type ReactionToMine = { conversation_uuid: string | null; created_at: string | null };

/** The time of a chat's newest activity for the reader: a message, or a reaction to one of theirs. */
export function latestActivityAt(
  conversationUuid: string,
  latestMessageAt: string,
  reactionsToMine: readonly ReactionToMine[],
): string {
  let latest = latestMessageAt;
  for (const { conversation_uuid, created_at } of reactionsToMine) {
    if (conversation_uuid !== conversationUuid || !created_at) continue;
    if (new Date(created_at).getTime() > new Date(latest).getTime()) latest = created_at;
  }
  return latest;
}

/** "You, Abby Lee and Bobby Ray", for a pill's tooltip: the reader first. */
export function reactorNames(
  userUuids: readonly string[],
  me: string | null,
  nameOf: (userUuid: string) => string,
): string {
  const others = userUuids.filter((uuid) => uuid !== me).map(nameOf);
  const names = me && userUuids.includes(me) ? ["You", ...others] : others;
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
