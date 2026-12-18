import { FileText } from "lucide-react";
import { sql, type Kysely } from "kysely";
import type { PowerSyncDB } from "@/lib/powersync/AppSchema";
import type { ConversationRef } from "../types";
import type { ConversationKindAdapter, MentionNotification } from "./types";

/**
 * Everything the chat knows about events, in one place. The rest of `features/conversations`
 * works on conversation ids and never reads `Events`.
 *
 * Never imports `SystemProvider`, so the data modules that use it still run in Node tests.
 */

/**
 * The conversation of an event always has the event's own id, so `Events.conversation_uuid`
 * equals `Events.id` (docs/specs/conversations-01-internal-chat.md, O2). Two offline devices that
 * open the chat on the same new event therefore create the same conversation, and PowerSync's
 * upserts merge them instead of one device's messages ending up in an unreachable conversation.
 */
export function eventConversationId(eventUuid: string): string {
  return eventUuid;
}

/** The conversation of an event, for the chat components and the writes. */
export function eventConversation(eventUuid: string): ConversationRef {
  return { id: eventConversationId(eventUuid), kind: "event" };
}

/**
 * The title and visibility of the events whose conversations the user is subscribed to. The
 * conversation id is the event id (above), so no join through `Events.conversation_uuid` is
 * needed, and an event created offline, whose `conversation_uuid` the server has not set yet,
 * still has its title.
 */
function subscribedSubjects(db: Kysely<PowerSyncDB>, userUuid: string) {
  return db
    .selectFrom("Events as e")
    .select([
      "e.id as conversation_uuid",
      sql<"event">`'event'`.as("kind"),
      "e.event_name as title",
      "e.deleted as hidden",
    ])
    .where("e.id", "in", (eb) =>
      eb
        .selectFrom("ConversationSubscriptions as es")
        .select("es.conversation_uuid")
        .where("es.user_uuid", "=", userUuid),
    );
}

/** Asks the server to email the mentioned users (fire and forget). */
function notifyMentions(conversationUuid: string, notification: MentionNotification) {
  fetch("/api/events/event-message-mention-notify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      // The conversation id is the event id (above).
      eventUuid: conversationUuid,
      senderUserUuid: notification.senderUserUuid,
      senderName: notification.senderName,
      messageBody: notification.messageBody,
      mentionedUserUuids: notification.mentionedUserUuids,
    }),
  }).catch(() => {});
}

export const eventKind: ConversationKindAdapter<"event"> = {
  kind: "event",
  topic: "Events",
  // The same icon as Quotes & Bookings in the sidebar.
  icon: FileText,
  untitled: "Untitled event",
  description: "Team-only chat for this event. Not visible to clients.",
  openLink: (conversationUuid) => ({
    href: `/quotes-bookings/${conversationUuid}`,
    label: "Open quote",
  }),
  subscribedSubjects,
  notifyMentions,
};
