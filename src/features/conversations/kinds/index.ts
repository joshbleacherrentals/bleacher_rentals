import type { Kysely } from "kysely";
import type { PowerSyncDB } from "@/lib/powersync/AppSchema";
import type { ConversationKind } from "../types";
import { eventKind } from "./event";
import type { ConversationKindAdapter } from "./types";

export type { ConversationKindAdapter, MentionNotification, SubjectPart } from "./types";

/** Every kind of conversation. Spec 02 adds "backlog". */
export const conversationKinds: { [K in ConversationKind]: ConversationKindAdapter<K> } = {
  event: eventKind,
};

/**
 * Title and visibility of the parent of every conversation the user is subscribed to, all kinds
 * together (a UNION ALL once there is more than one kind).
 */
export function subscribedSubjectsQuery(db: Kysely<PowerSyncDB>, userUuid: string) {
  return conversationKinds.event.subscribedSubjects(db, userUuid);
}
