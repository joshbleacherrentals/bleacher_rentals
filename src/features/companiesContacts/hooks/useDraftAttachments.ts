"use client";

import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";

export type DraftAttachment = {
  id: string;
  fileName: string;
  contentType: string | null;
  sizeBytes: number;
  storagePath: string;
};

type Row = {
  id: string;
  file_name: string | null;
  content_type: string | null;
  size_bytes: number | null;
  storage_path: string | null;
};

/** The files already uploaded for a draft, in the order they were added. Reactive. */
export function useDraftAttachments(draftId: string | null): DraftAttachment[] {
  const compiled = useMemo(
    () =>
      db
        .selectFrom("EmailMessageAttachments")
        .select(["id", "file_name", "content_type", "size_bytes", "storage_path"])
        .where("email_message_uuid", "=", draftId ?? "")
        .where("storage_path", "is not", null)
        .orderBy("created_at", "asc")
        .compile(),
    [draftId],
  );
  const { data } = useTypedQuery(compiled, expect<Row>());
  return useMemo(
    () =>
      (data ?? []).map((row) => ({
        id: row.id,
        fileName: row.file_name ?? "file",
        contentType: row.content_type,
        sizeBytes: row.size_bytes ?? 0,
        storagePath: row.storage_path ?? "",
      })),
    [data],
  );
}
