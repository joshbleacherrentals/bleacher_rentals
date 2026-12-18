"use client";

import { useMemo } from "react";
import { sql } from "kysely";
import { MessageSquare } from "lucide-react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { backlogConversationId } from "@/features/conversations/kinds/backlog";

type Props = {
  taskId: string;
  userUuid: string | null;
};

/**
 * The ticket's message count, or its unread count in red, from the ticket's conversation
 * (docs/specs/conversations-01-internal-chat.md §10). Deleted messages and system lines ("X created a
 * ticket.", "X joined") do not count, as the chat never shows a system line as unread.
 */
export function TaskMessageBadge({ taskId, userUuid }: Props) {
  const conversationUuid = backlogConversationId(taskId);
  const reader = userUuid ?? "__none__";

  const compiled = useMemo(
    () =>
      db
        .selectFrom("ConversationMessages as m")
        .select([
          sql<number>`count(*)`.as("total"),
          sql<number>`coalesce(sum(case when exists (
            select 1 from ConversationMessageReadReceipts rr
            where rr.message_id = m.id and rr.user_uuid = ${reader}
          ) then 0 else 1 end), 0)`.as("unread"),
        ])
        .where("m.conversation_uuid", "=", conversationUuid)
        .where("m.deleted_at", "is", null)
        .where("m.is_system", "=", 0)
        .compile(),
    [conversationUuid, reader],
  );

  const { data } = useTypedQuery(compiled, expect<{ total: number; unread: number }>());
  const total = data?.[0]?.total ?? 0;
  const unread = data?.[0]?.unread ?? 0;

  return (
    <div className="relative inline-flex items-center justify-center">
      <MessageSquare className={`size-4 ${total === 0 ? "text-gray-300" : "text-gray-400"}`} />
      {total > 0 && (
        <span
          className={`absolute -top-1.5 -right-2 min-w-[16px] h-4 rounded-full text-[9px] font-bold flex items-center justify-center px-0.5 leading-none ${
            unread > 0 ? "bg-red-500 text-white" : "bg-gray-200 text-gray-600"
          }`}
        >
          {unread > 0 ? unread : total}
        </span>
      )}
    </div>
  );
}
