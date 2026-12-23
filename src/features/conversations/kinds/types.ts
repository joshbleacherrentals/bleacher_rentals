import type { Kysely, SelectQueryBuilder } from "kysely";
import type { LucideIcon } from "lucide-react";
import type { PowerSyncDB } from "@/lib/powersync/AppSchema";
import type { ConversationKind } from "../types";

/**
 * What a conversation belongs to, as the chat sees it: one row per conversation the user is
 * subscribed to. `hidden` follows the parent's soft delete: the conversation is listed only when
 * it is exactly 0 (a NULL flag hides it, as `e.deleted = 0` did in SQL).
 */
export type SubjectPart = {
  conversation_uuid: string;
  kind: ConversationKind;
  title: string | null;
  hidden: number | null;
};

/**
 * One kind of conversation: the few things that differ between an event's chat and any other.
 * Everything else in `features/conversations` is the same for every kind.
 */
export type ConversationKindAdapter<K extends ConversationKind = ConversationKind> = {
  kind: K;
  /** The topic's name: the rail's tooltip and the list's heading on Messages → Internal. */
  topic: string;
  /** The topic's icon: on the rail, the list's heading, and each row of the All list. */
  icon: LucideIcon;
  /**
   * What the chat belongs to, in one word: "Ticket", "Event". Required for every kind: it goes before the
   * title wherever that stands alone, as in a pop-up, where a title can read like an error (`chatName`).
   */
  parentLabel: string;
  /** Shown when the parent has no title. */
  untitled: string;
  /** The line under the chat's heading. */
  description: string;
  /** The link to the parent, shown on the full-page chat. */
  openLink: (conversationUuid: string) => { href: string; label: string };
  /** Title and visibility of the parents of the user's subscribed conversations of this kind. */
  subscribedSubjects: (
    db: Kysely<PowerSyncDB>,
    userUuid: string,
  ) => SelectQueryBuilder<PowerSyncDB, never, SubjectPart>;
};
