import { sendMessage } from "@/features/conversations/db/messages";
import { backlogConversation } from "@/features/conversations/kinds/backlog";
import { autoSubscribeBacklogTask, subscribeToTask } from "./subscriptions";

export type TaskActor = {
  uuid: string | null;
  name: string;
};

/**
 * Side effects that used to run on every click of Save, and would flood the thread now
 * that saving happens on a debounce.
 *
 * The rule: `announceTaskCreated` runs once, on first commit; `announceTaskChanged`
 * runs at most once per editing session, when the modal closes.
 */

/** First commit of a draft: wire up subscribers and post the creation notice. */
export async function announceTaskCreated(opts: {
  taskId: string;
  actor: TaskActor;
  isBacklog: boolean;
}): Promise<void> {
  const { taskId, actor, isBacklog } = opts;

  if (actor.uuid) await subscribeToTask(taskId, actor.uuid);
  if (isBacklog) await autoSubscribeBacklogTask(taskId);

  if (!actor.uuid) return;
  // An ordinary message, so that a new ticket is unread and makes a sound for the others.
  await postNotice(taskId, actor.uuid, `${actor.name} created a ticket.`, false);
}

/** Editing session ended and something subscribers can see actually changed. */
export async function announceTaskChanged(opts: {
  taskId: string;
  actor: TaskActor;
}): Promise<void> {
  const { taskId, actor } = opts;
  if (!actor.uuid) return;
  // A system line (small grey text, never unread in the chat), like "X added Y to the chat".
  await postNotice(taskId, actor.uuid, `${actor.name} made changes to the ticket.`, true);
}

async function postNotice(
  taskId: string,
  senderUserUuid: string,
  body: string,
  isSystem: boolean,
): Promise<void> {
  await sendMessage({
    conversation: backlogConversation(taskId),
    userUuid: senderUserUuid,
    body,
    isSystem,
  });
}
