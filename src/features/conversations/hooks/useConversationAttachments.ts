"use client";

import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import type { MessageAttachment } from "../utils/attachments";

type Row = {
  id: string;
  message_id: string | null;
  storage_path: string | null;
  file_name: string | null;
  content_type: string | null;
  size_bytes: number | null;
  width: number | null;
  height: number | null;
};

/** Reactive files of one conversation, by message, in the order they were added. */
export function useConversationAttachments(conversationUuid: string) {
  const compiled = useMemo(
    () =>
      db
        .selectFrom("ConversationMessageAttachments as a")
        .innerJoin("ConversationMessages as m", "m.id", "a.message_id")
        .select([
          "a.id as id",
          "a.message_id as message_id",
          "a.storage_path as storage_path",
          "a.file_name as file_name",
          "a.content_type as content_type",
          "a.size_bytes as size_bytes",
          "a.width as width",
          "a.height as height",
        ])
        .where("m.conversation_uuid", "=", conversationUuid)
        .where("m.deleted_at", "is", null)
        .where("a.deleted_at", "is", null)
        .orderBy("a.created_at", "asc")
        .compile(),
    [conversationUuid],
  );

  const { data } = useTypedQuery(compiled, expect<Row>());

  const attachmentsByMessage = useMemo(() => {
    const map = new Map<string, MessageAttachment[]>();
    for (const row of data ?? []) {
      if (!row.message_id || !row.storage_path) continue;
      const files = map.get(row.message_id) ?? [];
      files.push({
        id: row.id,
        storagePath: row.storage_path,
        fileName: row.file_name ?? "file",
        contentType: row.content_type,
        sizeBytes: row.size_bytes ?? 0,
        width: row.width,
        height: row.height,
      });
      map.set(row.message_id, files);
    }
    return map;
  }, [data]);

  return { attachmentsByMessage };
}
