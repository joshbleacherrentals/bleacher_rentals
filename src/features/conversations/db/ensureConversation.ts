import type { Transaction } from "@powersync/web";
import { db } from "@/components/providers/SystemProvider";
import type { ConversationRef } from "../types";

/**
 * Makes sure the conversation exists locally, inside the caller's write transaction, and returns
 * its id. Idempotent: it inserts only when no local row has that id, so a conversation that is
 * already synced is never rewritten. It never writes the parent row: for an event, the database
 * sets `Events.conversation_uuid` itself when the event is inserted.
 *
 * Needed for a parent created offline, whose conversation has not come back from the server yet.
 * Two devices doing this for the same parent write the same id, and the uploads merge
 * (docs/specs/conversations-01-internal-chat.md, O2).
 */
export async function ensureConversation(
  tx: Transaction,
  conversation: ConversationRef,
): Promise<string> {
  const lookup = db
    .selectFrom("Conversations")
    .select(["id"])
    .where("id", "=", conversation.id)
    .limit(1)
    .compile();
  const existing = await tx.getAll<{ id: string }>(lookup.sql, [...lookup.parameters]);
  if (existing.length > 0) return conversation.id;

  const insert = db
    .insertInto("Conversations")
    .values({ id: conversation.id, kind: conversation.kind, created_at: new Date().toISOString() })
    .compile();
  await tx.execute(insert.sql, [...insert.parameters]);
  return conversation.id;
}
