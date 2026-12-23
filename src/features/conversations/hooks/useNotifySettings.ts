"use client";

import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { usePermissionsStore } from "@/features/userAccess/state/usePermissionsStore";
import { notifySetting, type NotifySetting } from "../utils/chatAlerts";

/** The current user's notification setting of each chat they are in, by conversation id. */
export function useNotifySettings(): ReadonlyMap<string, NotifySetting> {
  const userUuid = usePermissionsStore((s) => s.userId);
  const query = useMemo(
    () =>
      db
        .selectFrom("ConversationSubscriptions")
        .select(["conversation_uuid", "notify"])
        .where("user_uuid", "=", userUuid ?? "__none__")
        .compile(),
    [userUuid],
  );
  const { data } = useTypedQuery(
    query,
    expect<{ conversation_uuid: string | null; notify: string | null }>(),
  );
  return useMemo(
    () =>
      new Map(
        (data ?? []).flatMap((row) =>
          row.conversation_uuid ? [[row.conversation_uuid, notifySetting(row.notify)]] : [],
        ),
      ),
    [data],
  );
}
