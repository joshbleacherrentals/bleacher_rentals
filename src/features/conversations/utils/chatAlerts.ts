import { sql, type Kysely } from "kysely";
import type { PowerSyncDB } from "@/lib/powersync/AppSchema";
import { truncateReplyPreview } from "./replyPreview";

// Which new messages make a sound or a pop-up (docs/specs/conversations-01-internal-chat.md §16).

/** `ConversationSubscriptions.notify`: what one person wants to hear from one chat. */
export type NotifySetting = "all" | "mentions" | "mute";

/** Null on a row this device wrote, or received before the column was there: the default. */
export const notifySetting = (value: string | null | undefined): NotifySetting =>
  value === "mentions" || value === "mute" ? value : "all";

export type AlertRow = {
  id: string;
  conversation_uuid: string | null;
  body: string | null;
  gif_url: string | null;
  created_at: string | null;
  sender_first_name: string | null;
  sender_last_name: string | null;
  notify: string | null;
  mentions_me: number | null;
  replies_to_me: number | null;
};

/**
 * Messages by others, unread by the user, in the chats they are in, written after `since`. The times
 * are compared as times: this device writes "2026-12-22T…" and the server "2026-12-22 …".
 */
export function alertRowsQuery(db: Kysely<PowerSyncDB>, userUuid: string, since: string) {
  return db
    .selectFrom("ConversationMessages as m")
    .innerJoin("ConversationSubscriptions as s", (join) =>
      join
        .onRef("s.conversation_uuid", "=", "m.conversation_uuid")
        .on("s.user_uuid", "=", userUuid),
    )
    .leftJoin("Users as u", "u.id", "m.user_uuid")
    .leftJoin("ConversationMessages as parent", "parent.id", "m.reply_to_message_id")
    .select((eb) => [
      "m.id",
      "m.conversation_uuid",
      "m.body",
      "m.gif_url",
      "m.created_at",
      "u.first_name as sender_first_name",
      "u.last_name as sender_last_name",
      "s.notify",
      eb
        .exists(
          eb
            .selectFrom("ConversationMessageMentions as men")
            .select("men.id")
            .whereRef("men.message_id", "=", "m.id")
            .where("men.mentioned_user_uuid", "=", userUuid),
        )
        .$castTo<number | null>()
        .as("mentions_me"),
      sql<number | null>`parent.user_uuid = ${userUuid}`.as("replies_to_me"),
    ])
    .where(sql<boolean>`julianday(m.created_at) > julianday(${since})`)
    .where("m.user_uuid", "!=", userUuid)
    .where("m.deleted_at", "is", null)
    .where((eb) => eb.or([eb("m.is_system", "is", null), eb("m.is_system", "=", 0)]))
    .where((eb) =>
      eb.not(
        eb.exists(
          eb
            .selectFrom("ConversationMessageReadReceipts as rr")
            .select("rr.id")
            .whereRef("rr.message_id", "=", "m.id")
            .where("rr.user_uuid", "=", userUuid),
        ),
      ),
    )
    .compile();
}

/** direct: a mention of the user, or a reply to them. */
export type AlertLevel = "message" | "direct";

export const alertLevel = (row: AlertRow): AlertLevel =>
  row.mentions_me || row.replies_to_me ? "direct" : "message";

/**
 * What of `rows` is new since the last time, by the setting of its chat. `handled` remembers each
 * message and at which level: a mention can arrive a moment after its message, and then still counts.
 */
export function newAlerts(
  rows: readonly AlertRow[],
  handled: Map<string, AlertLevel>,
): { sound: AlertLevel | null; popUps: AlertRow[] } {
  const popUps: AlertRow[] = [];
  let sound: AlertLevel | null = null;
  for (const row of rows) {
    const level = alertLevel(row);
    const before = handled.get(row.id);
    if (before === level || before === "direct") continue;
    handled.set(row.id, level);

    const setting = notifySetting(row.notify);
    if (setting === "mute" || (setting === "mentions" && level === "message")) continue;
    popUps.push(row);
    if (sound !== "direct") sound = level;
  }
  return { sound, popUps };
}

export type PopUp = { conversationUuid: string; tag: string; title: string; body: string };

/**
 * One pop-up per chat: a computer that wakes up does not show twenty. It is about the newest mention or
 * reply, or else the newest message.
 */
export function popUpsOf(
  rows: readonly AlertRow[],
  nameOfChat: (conversationUuid: string) => string | undefined,
): PopUp[] {
  const byChat = new Map<string, AlertRow[]>();
  for (const row of rows) {
    if (!row.conversation_uuid) continue;
    byChat.set(row.conversation_uuid, [...(byChat.get(row.conversation_uuid) ?? []), row]);
  }
  const time = (row: AlertRow) => (row.created_at ? new Date(row.created_at).getTime() : 0);

  return [...byChat].flatMap(([conversationUuid, chatRows]) => {
    const chat = nameOfChat(conversationUuid);
    // Its event or ticket was deleted.
    if (chat === undefined) return [];
    const direct = chatRows.filter((row) => alertLevel(row) === "direct");
    const newest = (direct.length > 0 ? direct : chatRows).reduce((a, b) =>
      time(b) >= time(a) ? b : a,
    );
    const sender =
      [newest.sender_first_name, newest.sender_last_name]
        .map((name) => name?.trim())
        .filter(Boolean)
        .join(" ") || "Someone";
    const did = newest.mentions_me
      ? " mentioned you"
      : newest.replies_to_me
        ? " replied to you"
        : "";
    const more = chatRows.length > 1 ? ` (+${chatRows.length - 1} more)` : "";
    const text =
      truncateReplyPreview(newest.body ?? "") || (newest.gif_url ? "Sent a GIF" : "Sent a file");
    return [
      {
        conversationUuid,
        tag: newest.id,
        title: `${sender}${did}${more}`,
        body: `${chat}\n${text}`,
      },
    ];
  });
}
