import { sql, type Kysely } from "kysely";
import { CodeXml } from "lucide-react";
import type { PowerSyncDB } from "@/lib/powersync/AppSchema";
import type { ConversationRef } from "../types";
import type { ConversationKindAdapter } from "./types";

/**
 * Everything the chat knows about backlog and roadmap tickets (`RoadmapTasks`), in one place
 * (docs/specs/conversations-01-internal-chat.md §10).
 *
 * Never imports `SystemProvider`, so the data modules that use it still run in Node tests.
 */

/** A ticket's conversation has the ticket's own id: `RoadmapTasks.conversation_uuid` = `id` (O2). */
export function backlogConversationId(taskId: string): string {
  return taskId;
}

/** The conversation of a ticket, for the chat components and the writes. */
export function backlogConversation(taskId: string): ConversationRef {
  return { id: backlogConversationId(taskId), kind: "backlog" };
}

/**
 * The title and visibility of the tickets whose conversations the user is subscribed to. A
 * soft-deleted ticket hides its chat, as a deleted event does.
 */
function subscribedSubjects(db: Kysely<PowerSyncDB>, userUuid: string) {
  return db
    .selectFrom("RoadmapTasks as t")
    .select([
      "t.id as conversation_uuid",
      sql<"backlog">`'backlog'`.as("kind"),
      "t.title as title",
      sql<number>`case when t.deleted_at is null then 0 else 1 end`.as("hidden"),
    ])
    .where("t.id", "in", (eb) =>
      eb
        .selectFrom("ConversationSubscriptions as s")
        .select("s.conversation_uuid")
        .where("s.user_uuid", "=", userUuid),
    );
}

export const backlogKind: ConversationKindAdapter<"backlog"> = {
  kind: "backlog",
  topic: "Backlog",
  // The same icon as the developer roadmap in the header's product menu.
  icon: CodeXml,
  parentLabel: "Ticket",
  untitled: "Untitled ticket",
  description: "Team-only chat for this ticket.",
  // The ticket modal opens any ticket by id, a sprint task included.
  openLink: (conversationUuid) => ({
    href: `/roadmap/backlog?ticket=${conversationUuid}`,
    label: "Open ticket",
  }),
  subscribedSubjects,
};
