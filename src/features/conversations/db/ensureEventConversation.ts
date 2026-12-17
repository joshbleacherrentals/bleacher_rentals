import type { Transaction } from "@powersync/web";
import { db } from "@/components/providers/SystemProvider";
import { eventConversationId } from "../ids";

/**
 * Makes sure the event's conversation exists locally, inside the caller's write transaction, and
 * returns its id. Idempotent: it inserts only when no local row has that id, so a conversation
 * that is already synced is never rewritten. It never writes `Events`: the database sets
 * `Events.conversation_uuid` itself when the event is inserted.
 *
 * Needed for an event created offline, whose conversation has not come back from the server yet.
 * Two devices doing this for the same event write the same id, and the uploads merge
 * (docs/specs/conversations-01-internal-chat.md, O2).
 */
export async function ensureEventConversation(tx: Transaction, eventUuid: string): Promise<string> {
  const id = eventConversationId(eventUuid);

  const lookup = db
    .selectFrom("Conversations")
    .select(["id"])
    .where("id", "=", id)
    .limit(1)
    .compile();
  const existing = await tx.getAll<{ id: string }>(lookup.sql, [...lookup.parameters]);
  if (existing.length > 0) return id;

  const insert = db
    .insertInto("Conversations")
    .values({ id, kind: "event", created_at: new Date().toISOString() })
    .compile();
  await tx.execute(insert.sql, [...insert.parameters]);
  return id;
}
