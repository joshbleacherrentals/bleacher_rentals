import { db } from "@/components/providers/SystemProvider";
import { typedExecute } from "@/lib/powersync/typedQuery";

/**
 * Soft-deletes a message: sets `deleted_at` and keeps the row (D5). A message already deleted
 * keeps its first `deleted_at`. Nothing ever issues DELETE on ConversationMessages; the database
 * has no delete policy for it.
 */
export async function softDeleteConversationMessage(messageId: string): Promise<void> {
  await typedExecute(
    db
      .updateTable("ConversationMessages")
      .set({ deleted_at: new Date().toISOString() })
      .where("id", "=", messageId)
      .where("deleted_at", "is", null)
      .compile(),
  );
}
