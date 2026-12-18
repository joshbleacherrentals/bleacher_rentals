import { db } from "@/components/providers/SystemProvider";
import { expect, typedGetAll } from "@/lib/powersync/typedQuery";
import { subscribeToConversation } from "@/features/conversations/db/subscriptions";
import { backlogConversation } from "@/features/conversations/kinds/backlog";

/** Puts the user in the ticket's chat (idempotent). */
export async function subscribeToTask(taskId: string, userUuid: string): Promise<string> {
  return subscribeToConversation(backlogConversation(taskId), userUuid);
}

/**
 * Subscribes all active developers who have auto_subscribe_to_new_tickets = true
 * to the given task. Called automatically when a new backlog ticket is created.
 */
export async function autoSubscribeBacklogTask(taskId: string): Promise<void> {
  const developers = await typedGetAll(
    db
      .selectFrom("Developers")
      .select(["user_uuid"])
      .where("is_active", "=", 1)
      .where("auto_subscribe_to_new_tickets", "=", 1)
      .compile(),
    expect<{ user_uuid: string | null }>(),
  );

  for (const dev of developers) {
    if (!dev.user_uuid) continue;
    await subscribeToTask(taskId, dev.user_uuid);
  }
}
