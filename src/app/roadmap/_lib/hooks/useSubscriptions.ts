"use client";

import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { useMemo } from "react";

// A ticket's chat is the conversation with the ticket's own id (RoadmapTasks.conversation_uuid = id,
// docs/specs/conversations-01-internal-chat.md §10), so conversation ids here are task ids.

/** The ids of the tickets whose chat the user is in. */
export function useMySubscribedTaskIds(userUuid: string | null) {
  const safeUuid = userUuid ?? "__none__";

  const compiled = useMemo(
    () =>
      db
        .selectFrom("ConversationSubscriptions")
        .select(["conversation_uuid"])
        .where("user_uuid", "=", safeUuid)
        .compile(),
    [safeUuid],
  );

  const { data } = useTypedQuery(compiled, expect<{ conversation_uuid: string | null }>());

  return useMemo(
    () => new Set((data ?? []).map((r) => r.conversation_uuid).filter(Boolean) as string[]),
    [data],
  );
}

/** Returns a map of taskId → userUuid[] for every backlog conversation in the local DB. */
export function useAllTaskSubscriptionsMap(): Map<string, string[]> {
  const compiled = useMemo(
    () =>
      db
        .selectFrom("ConversationSubscriptions as s")
        .innerJoin("Conversations as c", "c.id", "s.conversation_uuid")
        .select(["s.conversation_uuid as task_id", "s.user_uuid as user_uuid"])
        .where("c.kind", "=", "backlog")
        .compile(),
    [],
  );

  const { data } = useTypedQuery(
    compiled,
    expect<{ task_id: string | null; user_uuid: string | null }>(),
  );

  return useMemo(() => {
    const map = new Map<string, string[]>();
    for (const r of data ?? []) {
      if (!r.task_id || !r.user_uuid) continue;
      const existing = map.get(r.task_id) ?? [];
      existing.push(r.user_uuid);
      map.set(r.task_id, existing);
    }
    return map;
  }, [data]);
}
