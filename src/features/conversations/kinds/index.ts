import type { Kysely } from "kysely";
import type { PowerSyncDB } from "@/lib/powersync/AppSchema";
import type { ConversationKind } from "../types";
import { backlogKind } from "./backlog";
import { eventKind } from "./event";
import type { ConversationKindAdapter } from "./types";

export type { ConversationKindAdapter, SubjectPart } from "./types";

/** Every kind of conversation (docs/specs/conversations-01-internal-chat.md §10 adds the backlog). */
export const conversationKinds: { [K in ConversationKind]: ConversationKindAdapter<K> } = {
  event: eventKind,
  backlog: backlogKind,
};

/** "Ticket: Fix the login": the chat's title where nothing around it says what it is. */
export const chatName = (kind: ConversationKind, title: string) =>
  `${conversationKinds[kind].parentLabel}: ${title}`;

/**
 * Title and visibility of the parent of every conversation the user is subscribed to, all kinds
 * together.
 */
export function subscribedSubjectsQuery(db: Kysely<PowerSyncDB>, userUuid: string) {
  return conversationKinds.event
    .subscribedSubjects(db, userUuid)
    .unionAll(conversationKinds.backlog.subscribedSubjects(db, userUuid));
}
